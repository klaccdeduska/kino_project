import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { RowDataPacket } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { DatabaseService } from '../database/database.service';
import { issueCheckoutWindow, verifyCheckoutWindow } from './checkout-window';

export interface MovieRow extends RowDataPacket {
  id: number;
  title: string;
  genre: string;
  duration: number;
  description: string;
  releaseYear: number;
  director: string;
  ageRating: string;
  poster: string | null;
  trailer: string | null;
  hasUpcomingSessions?: number;
}

export interface SessionRow extends RowDataPacket {
  id: number;
  movieId: number;
  date: string;
  time: string;
  hallId: number;
  hallName: string;
  language: string;
  subtitles: string | null;
  format: string;
}

export interface HallRow {
  id: string;
  category: 'standard' | 'double' | 'vip';
  seatCount: number;
}

interface BookingSessionRow extends SessionRow {
  seatLayout: string | HallRow[];
}

interface BookedSeatRow extends RowDataPacket {
  seat: string;
  orderId: string;
}

interface BookingOrderRow extends RowDataPacket {
  cancellationTokenHash: string;
  cancelledAt: Date | null;
}

interface CheckoutSessionRow extends RowDataPacket {
  timeUntilShowtimeMs: number;
}

const uuidV4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuidV4.test(value);
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

const SELECT_MOVIES = `
  SELECT
    id,
    title,
    genre,
    duration,
    description,
    release_year AS releaseYear,
    director,
    age_rating AS ageRating,
    poster_url AS poster,
    trailer_url AS trailer
  FROM movies
`;

const selectSessions = (includeLayout = false) => `
  SELECT
    s.id,
    s.movie_id AS movieId,
    DATE_FORMAT(s.starts_at, '%Y-%m-%d') AS date,
    DATE_FORMAT(s.starts_at, '%H:%i') AS time,
    h.id AS hallId,
    h.name AS hallName,
    s.language,
    s.subtitles,
    s.format${includeLayout ? ', h.seat_layout AS seatLayout' : ''}
  FROM sessions AS s
  JOIN halls AS h ON h.id = s.hall_id
`;

const upcomingSession = `${selectSessions(true)} WHERE s.movie_id = ? AND s.id = ? AND s.starts_at > NOW()`;

function parseLayout(layout: BookingSessionRow['seatLayout']): HallRow[] {
  return typeof layout === 'string'
    ? (JSON.parse(layout) as HallRow[])
    : layout;
}

@Injectable()
export class MoviesService {
  constructor(private readonly database: DatabaseService) {}

  async findAll() {
    const [rows] = await this.database.pool.query<MovieRow[]>(`
      SELECT catalog.*, EXISTS (
        SELECT 1 FROM sessions AS s
        JOIN halls AS h ON h.id = s.hall_id
        WHERE s.movie_id = catalog.id AND s.starts_at > NOW()
      ) AS hasUpcomingSessions
      FROM (${SELECT_MOVIES}) AS catalog
      WHERE catalog.title NOT LIKE '[LOAD]%'
      ORDER BY catalog.id
    `);

    return rows.map((movie) => ({
      ...movie,
      hasUpcomingSessions: Boolean(movie.hasUpcomingSessions),
    }));
  }

  async findSession(movieId: number, sessionId: number) {
    const [rows] = await this.database.pool.query<BookingSessionRow[]>(
      upcomingSession,
      [movieId, sessionId],
    );
    if (!rows[0]) return undefined;
    const { seatLayout, ...session } = rows[0];
    const [booked] = await this.database.pool.query<BookedSeatRow[]>(
      'SELECT seat FROM booked_seats WHERE session_id = ?',
      [sessionId],
    );
    return {
      ...session,
      seatLayout: parseLayout(seatLayout),
      occupiedSeats: booked.map(({ seat }) => seat),
    };
  }

  async startCheckout(movieId: number, sessionId: number) {
    const [[session]] = await this.database.pool.execute<CheckoutSessionRow[]>(
      `SELECT TIMESTAMPDIFF(MICROSECOND, NOW(3), starts_at) DIV 1000 AS timeUntilShowtimeMs
       FROM sessions WHERE id = ? AND movie_id = ? AND starts_at > NOW(3)`,
      [sessionId, movieId],
    );
    if (!session) throw new NotFoundException('Session not found');
    return issueCheckoutWindow(movieId, sessionId, session.timeUntilShowtimeMs);
  }

  async bookSeats(
    movieId: number,
    sessionId: number,
    orderId: unknown,
    seats: unknown,
    cancellationToken: unknown,
    checkoutToken: unknown,
  ) {
    if (
      !isUuid(orderId) ||
      !isUuid(cancellationToken) ||
      cancellationToken === orderId ||
      !Array.isArray(seats) ||
      !seats.length ||
      !seats.every(
        (seat): seat is string =>
          typeof seat === 'string' && /^[A-Z]-[1-9][0-9]?$/.test(seat),
      ) ||
      new Set(seats).size !== seats.length
    ) {
      throw new BadRequestException('Invalid booking');
    }

    const expiresAt = verifyCheckoutWindow(movieId, sessionId, checkoutToken);

    return this.withBookingTransaction(async (connection) => {
      const [[session]] = await connection.query<BookingSessionRow[]>(
        `${upcomingSession} FOR UPDATE`,
        [movieId, sessionId],
      );
      if (!session) throw new NotFoundException('Session not found');

      const tokenHash = hashToken(cancellationToken);
      const order = await this.findBookingOrder(connection, sessionId, orderId);
      if (
        order &&
        (order.cancelledAt || order.cancellationTokenHash !== tokenHash)
      ) {
        throw new ConflictException('This order cannot be reused');
      }

      const layout = parseLayout(session.seatLayout);
      const selected = new Set<string>(seats);
      for (const seat of selected) {
        const [rowId, number] = seat.split('-');
        const row = layout.find(({ id }) => id === rowId);
        const position = Number(number);
        const paired = position % 2 ? position + 1 : position - 1;
        if (
          !row ||
          position > row.seatCount ||
          (row.category === 'double' && !selected.has(`${rowId}-${paired}`))
        ) {
          throw new BadRequestException('Invalid seat selection');
        }
      }

      const [booked] = await connection.query<BookedSeatRow[]>(
        'SELECT seat, order_id AS orderId FROM booked_seats WHERE session_id = ?',
        [sessionId],
      );
      const previous = booked.filter((seat) => seat.orderId === orderId);
      if (previous.length) {
        if (
          !order ||
          previous.length !== selected.size ||
          previous.some(({ seat }) => !selected.has(seat))
        ) {
          throw new ConflictException(
            'This order already has a different seat selection',
          );
        }
      } else {
        if (Date.now() >= expiresAt)
          throw new GoneException('Checkout time expired');
        if (booked.some(({ seat }) => selected.has(seat))) {
          throw new ConflictException('Some seats are already booked');
        }
        await connection.execute(
          'INSERT INTO booking_orders (session_id, order_id, cancellation_token_hash) VALUES (?, ?, ?)',
          [sessionId, orderId, tokenHash],
        );
        await connection.query(
          'INSERT INTO booked_seats (session_id, seat, order_id) VALUES ?',
          [Array.from(selected, (seat) => [sessionId, seat, orderId])],
        );
      }

      return { orderId };
    }).catch((error: unknown) => {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Some seats are already booked');
      }
      throw error;
    });
  }

  async cancelBooking(
    movieId: number,
    sessionId: number,
    orderId: string,
    cancellationToken: unknown,
  ) {
    if (!isUuid(orderId) || !isUuid(cancellationToken)) {
      throw new BadRequestException('Invalid booking cancellation');
    }

    return this.withBookingTransaction(async (connection) => {
      const [[session]] = await connection.execute<RowDataPacket[]>(
        'SELECT id FROM sessions WHERE id = ? AND movie_id = ? FOR UPDATE',
        [sessionId, movieId],
      );
      if (!session) throw new NotFoundException('Booking not found');

      const order = await this.findBookingOrder(connection, sessionId, orderId);
      if (
        !order ||
        order.cancellationTokenHash !== hashToken(cancellationToken)
      ) {
        throw new NotFoundException('Booking not found');
      }
      if (order.cancelledAt) return;

      const [[upcoming]] = await connection.execute<RowDataPacket[]>(
        'SELECT id FROM sessions WHERE id = ? AND starts_at > NOW()',
        [sessionId],
      );
      if (!upcoming)
        throw new ConflictException('This session has already started');

      await connection.execute(
        'DELETE FROM booked_seats WHERE session_id = ? AND order_id = ?',
        [sessionId, orderId],
      );
      await connection.execute(
        'UPDATE booking_orders SET cancelled_at = NOW() WHERE session_id = ? AND order_id = ?',
        [sessionId, orderId],
      );
    });
  }

  private async findBookingOrder(
    connection: PoolConnection,
    sessionId: number,
    orderId: string,
  ) {
    const [[order]] = await connection.execute<BookingOrderRow[]>(
      'SELECT cancellation_token_hash AS cancellationTokenHash, cancelled_at AS cancelledAt FROM booking_orders WHERE session_id = ? AND order_id = ?',
      [sessionId, orderId],
    );
    return order;
  }

  private async withBookingTransaction<T>(
    work: (connection: PoolConnection) => Promise<T>,
  ): Promise<T> {
    const connection = await this.database.pool.getConnection();
    try {
      await connection.beginTransaction();
      const result = await work(connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async findSessions(movieId: number) {
    const [rows] = await this.database.pool.query<SessionRow[]>(
      `${selectSessions()} WHERE s.movie_id = ? AND s.starts_at > NOW() ORDER BY s.starts_at, s.id`,
      [movieId],
    );
    return rows;
  }

  async findOne(id: number) {
    const [rows] = await this.database.pool.query<MovieRow[]>(
      `${SELECT_MOVIES} WHERE id = ?`,
      [id],
    );
    return rows[0];
  }
}

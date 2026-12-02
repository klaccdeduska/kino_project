import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service';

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

  async bookSeats(
    movieId: number,
    sessionId: number,
    orderId: unknown,
    seats: unknown,
  ) {
    if (
      typeof orderId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
        orderId,
      ) ||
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

    const connection = await this.database.pool.getConnection();
    try {
      await connection.beginTransaction();
      const [[session]] = await connection.query<BookingSessionRow[]>(
        `${upcomingSession} FOR UPDATE`,
        [movieId, sessionId],
      );
      if (!session) throw new NotFoundException('Session not found');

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
          previous.length !== selected.size ||
          previous.some(({ seat }) => !selected.has(seat))
        ) {
          throw new ConflictException(
            'This order already has a different seat selection',
          );
        }
      } else {
        if (booked.some(({ seat }) => selected.has(seat))) {
          throw new ConflictException('Some seats are already booked');
        }
        await connection.query(
          'INSERT INTO booked_seats (session_id, seat, order_id) VALUES ?',
          [Array.from(selected, (seat) => [sessionId, seat, orderId])],
        );
      }

      await connection.commit();
      return { orderId };
    } catch (error) {
      await connection.rollback();
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Some seats are already booked');
      }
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

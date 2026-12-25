import { readPricing, discounts, type SeatType, type TicketCategory } from './ticket-pricing';
import { mailMode } from '../mail/mail.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { DatabaseService } from '../database/database.service';
import { issueCheckoutWindow, verifyCheckoutWindow } from './checkout-window';

export interface MovieRow extends RowDataPacket {
  id: number;
  title: string;
  genre: string;
  duration: number;
  description: string;
  shortDescription: string | null;
  releaseYear: number;
  director: string;
  ageRating: string;
  poster: string | null;
  backdrop: string | null;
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
  cinemaId: number | null;
  cinemaName: string | null;
  cinemaCity: string | null;
  language: string;
  subtitles: string | null;
  format: string;
}

export interface HallRow {
  id: string;
  category: SeatType;
  specialSeats?: Record<number, 'accessible' | 'superVip' | 'vip'>;
  seatCount: number;
}

export interface CinemaLocation {
  id: number;
  name: string;
  city: string;
  halls: { id: number; name: string; supports3d: boolean; seats: number; seatLayout: HallRow[] }[];
}

export interface HallScreening extends RowDataPacket {
  id: number;
  movieId: number;
  title: string;
  date: string;
  time: string;
  format: string;
}

interface CinemaHallRow extends RowDataPacket {
  cinemaId: number;
  cinemaName: string;
  city: string;
  hallId: number | null;
  hallName: string | null;
  supports3d: number | null;
  seatLayout: string | HallRow[] | null;
}

interface BookingSessionRow extends SessionRow {
  seatLayout: string | HallRow[];
}

interface BookedSeatRow extends RowDataPacket {
  seat: string;
  orderId: string;
  ticketCode: string | null;
}

interface AdmissionRow extends RowDataPacket {
  opensAt: string;
  ticketSnapshot: StoredTicket[] | string | null;
  seat: string;
  movieTitle: string;
  hallName: string;
  cinemaName: string | null;
  cinemaCity: string | null;
  sessionTime: string;
  admittedAt: Date | null;
  admissionOpen: number;
  admissionClosed: number;
}

interface StoredTicket {
  seat: string;
  category: TicketCategory;
  seatType: SeatType;
  priceCents: number;
  code: string;
}

interface UserTicketRow extends RowDataPacket {
  admitted: number;
  resendAfter: number;
  mailStatus: string | null;
  mailMode: string | null;
  poster: string | null;
  cinemaName: string | null;
  cinemaCity: string | null;
  orderId: string;
  sessionId: number;
  movieId: number;
  movieTitle: string;
  hallId: number;
  hallName: string;
  date: string;
  time: string;
  purchasedAt: Date;
  cancelledAt: Date | null;
  seat: string | null;
  ticketCode: string | null;
  ticketSnapshot: string | StoredTicket[] | null;
  totalCents: number | null;
  giftCents: number;
  giftBalance: number | null;
}

interface BookingOrderRow extends RowDataPacket {
  giftCardId: number | null;
  giftCents: number;
  userId: number | null;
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
    short_description AS shortDescription,
    release_year AS releaseYear,
    director,
    age_rating AS ageRating,
    poster_url AS poster,
    backdrop_url AS backdrop,
    trailer_url AS trailer
  FROM movies
`;

export const selectSessions = (includeLayout = false) => `
  SELECT
    s.id,
    s.movie_id AS movieId,
    DATE_FORMAT(s.starts_at, '%Y-%m-%d') AS date,
    DATE_FORMAT(s.starts_at, '%H:%i') AS time,
    h.id AS hallId,
    COALESCE(h.display_name, h.name) AS hallName,
    c.id AS cinemaId,
    c.name AS cinemaName,
    c.city AS cinemaCity,
    s.language,
    s.subtitles,
    s.format${includeLayout ? ', h.seat_layout AS seatLayout' : ''}
  FROM sessions AS s
  JOIN halls AS h ON h.id = s.hall_id
  LEFT JOIN cinemas AS c ON c.id = h.cinema_id
`;

const upcomingSession = `${selectSessions(true)} WHERE s.movie_id = ? AND s.id = ? AND s.starts_at > NOW()`;

// Counts are per row. Keep the centre seats together and leave a neighbour
// next to each wheelchair space. Only the four seeded layouts use these plans.
const demoPlans: Record<string, {
  premiumRow: string;
  superVip: number;
  extraVip?: { row: string; count: number };
  accessibleRows: string[];
}> = {
  'D6v C6d B6d A6v': { premiumRow: 'D', superVip: 2, accessibleRows: ['A'] },
  'E8v D8d C8s B8s A8s': { premiumRow: 'E', superVip: 4, accessibleRows: ['A'] },
  'G8s F8s E8v D8d C8s B8s A8s': {
    premiumRow: 'E', superVip: 6, extraVip: { row: 'F', count: 4 }, accessibleRows: ['A'],
  },
  'H12v G14s F14s E14s D14s C14s B14s A14s': {
    premiumRow: 'H', superVip: 8, extraVip: { row: 'G', count: 8 }, accessibleRows: ['A', 'B'],
  },
};

function parseLayout(layout: BookingSessionRow['seatLayout']): HallRow[] {
  const rows = typeof layout === 'string'
    ? (JSON.parse(layout) as HallRow[])
    : layout;
  // Demo plans only. A hall with an explicit seat map always keeps its own assignments.
  if (rows.some(row => row.specialSeats)) return rows;
  const signature = rows.map(row => row.id + row.seatCount + row.category[0]).join(' ');
  const plan = demoPlans[signature];
  if (!plan) return rows;
  return rows.map(row => {
    const specialSeats: NonNullable<HallRow['specialSeats']> = {};
    if (plan.accessibleRows.includes(row.id)) {
      specialSeats[1] = specialSeats[row.seatCount] = 'accessible';
    }
    const premium = row.id === plan.premiumRow;
    const count = premium ? plan.superVip : plan.extraVip?.row === row.id ? plan.extraVip.count : 0;
    const first = (row.seatCount - count) / 2 + 1;
    for (let seat = first; seat < first + count; seat++) {
      specialSeats[seat] = premium ? 'superVip' : 'vip';
    }
    return { ...row, specialSeats };
  });
}

@Injectable()
export class MoviesService {
  async findProgramme(date: string) {
    const [sessions] = await this.database.pool.execute<SessionRow[]>(
      `${selectSessions()}
       JOIN movies m ON m.id = s.movie_id
       WHERE s.starts_at >= ? AND s.starts_at < DATE_ADD(?, INTERVAL 1 DAY)
         AND s.starts_at > NOW() AND m.title NOT LIKE '[LOAD]%'
       ORDER BY s.starts_at, s.id`,
      [date, date],
    );
    return sessions;
  }

  async findHallSessions(cinemaId: number, hallId: number) {
    const [sessions] = await this.database.pool.execute<HallScreening[]>(
      `SELECT s.id, s.movie_id AS movieId, m.title,
              DATE_FORMAT(s.starts_at, '%Y-%m-%d') AS date,
              DATE_FORMAT(s.starts_at, '%H:%i') AS time, s.format
       FROM sessions s
       JOIN halls h ON h.id = s.hall_id
       JOIN movies m ON m.id = s.movie_id
       WHERE h.cinema_id = ? AND h.id = ? AND s.starts_at > NOW()
         AND m.title NOT LIKE '[LOAD]%'
       ORDER BY s.starts_at, s.id LIMIT 8`,
      [cinemaId, hallId],
    );
    return sessions;
  }

  async findCinemas(): Promise<CinemaLocation[]> {
    const [rows] = await this.database.pool.query<CinemaHallRow[]>(`
      SELECT c.id AS cinemaId, c.name AS cinemaName, c.city,
             h.id AS hallId, COALESCE(h.display_name, h.name) AS hallName,
             h.supports_3d AS supports3d, h.seat_layout AS seatLayout
      FROM cinemas c LEFT JOIN halls h ON h.cinema_id = c.id
      ORDER BY c.id, CASE h.display_name
        WHEN 'Hall 1' THEN 1 WHEN 'Hall 2' THEN 2 WHEN '3D Hall' THEN 3 ELSE 4 END, h.id
    `);
    const cinemas = new Map<number, CinemaLocation>();
    for (const row of rows) {
      let cinema = cinemas.get(row.cinemaId);
      if (!cinema) {
        cinema = {
          id: row.cinemaId,
          name: row.cinemaName,
          city: row.city,
          halls: [],
        };
        cinemas.set(cinema.id, cinema);
      }
      if (row.hallId !== null && row.hallName && row.seatLayout) {
        const seatLayout = parseLayout(row.seatLayout);
        cinema.halls.push({
          id: row.hallId,
          name: row.hallName,
          supports3d: Boolean(row.supports3d),
          seatLayout,
          seats: seatLayout.reduce(
            (total, section) => total + section.seatCount,
            0,
          ),
        });
      }
    }
    return [...cinemas.values()];
  }

  constructor(private readonly database: DatabaseService) { }

  async findUserOrders(userId: number, target?: { sessionId: number; orderId: string }) {
    const [rows] = await this.database.pool.execute<UserTicketRow[]>(
      `
      SELECT
        o.order_id AS orderId,
        o.mail_status AS mailStatus, o.mail_mode AS mailMode,
        GREATEST(0, 60 - COALESCE(TIMESTAMPDIFF(SECOND, o.mail_requested, NOW()), 60)) AS resendAfter,
        b.admitted_at IS NOT NULL AS admitted,
        o.session_id AS sessionId,
        s.movie_id AS movieId,
        m.title AS movieTitle,
        m.poster_url AS poster,
        c.name AS cinemaName,
        c.city AS cinemaCity,
        s.hall_id AS hallId,
        COALESCE(h.display_name, h.name) AS hallName,
        DATE_FORMAT(s.starts_at, '%Y-%m-%d') AS date,
        DATE_FORMAT(s.starts_at, '%H:%i') AS time,
        o.created_at AS purchasedAt,
        o.cancelled_at AS cancelledAt,
        o.ticket_snapshot AS ticketSnapshot,
        o.total_cents AS totalCents, o.gift_cents AS giftCents, g.balance_cents AS giftBalance,
        b.seat,
        b.ticket_code AS ticketCode
      FROM booking_orders AS o
      LEFT JOIN gift_cards g ON g.id = o.gift_card_id AND g.owner_id = o.user_id
      JOIN sessions AS s ON s.id = o.session_id
      JOIN movies AS m ON m.id = s.movie_id
      JOIN halls AS h ON h.id = s.hall_id
      LEFT JOIN cinemas AS c ON c.id = h.cinema_id
      LEFT JOIN booked_seats AS b
        ON b.session_id = o.session_id
        AND b.order_id = o.order_id
      WHERE o.user_id = ?
        ${target ? 'AND o.session_id = ? AND o.order_id = ?' : ''}
      ORDER BY s.starts_at DESC, o.order_id, b.seat
    `,
      target ? [userId, target.sessionId, target.orderId] : [userId],
    );

    const orders = new Map<
      string,
      {
        id: string;
        sessionId: number;
        movieId: number;
        movieTitle: string;
        mailStatus: string | null;
        mailMode: string | null;
        resendAfter: number;
        poster: string | null;
        cinemaName: string | null;
        cinemaCity: string | null;
        hallId: number;
        hallName: string;
        date: string;
        time: string;
        purchasedAt: Date;
        cancelledAt: Date | null;
        seats: string[];
        totalCents: number | null;
        giftCents: number;
        giftBalance: number | null;
        tickets: Record<
          string,
          {
            code: string | null;
            admitted?: boolean;
            category?: StoredTicket['category'];
            seatType?: StoredTicket['seatType'];
            priceCents?: number;
          }
        >;
      }
    >();

    const purchasedCodes = new Map<string, string>();
    for (const row of rows) {
      const key = `${row.sessionId}:${row.orderId}`;
      let order = orders.get(key);

      if (!order) {
        const snapshot: StoredTicket[] | null =
          typeof row.ticketSnapshot === 'string'
            ? JSON.parse(row.ticketSnapshot)
            : row.ticketSnapshot;

        order = {
          id: row.orderId,
          sessionId: row.sessionId,
          movieId: row.movieId,
          movieTitle: row.movieTitle,
          mailStatus: row.mailStatus,
          mailMode: row.mailMode,
          resendAfter: Number(row.resendAfter),
          poster: row.poster,
          cinemaName: row.cinemaName,
          cinemaCity: row.cinemaCity,
          hallId: row.hallId,
          hallName: row.hallName,
          date: row.date,
          time: row.time,
          purchasedAt: row.purchasedAt,
          cancelledAt: row.cancelledAt,
          totalCents: row.totalCents,
          giftCents: row.giftCents,
          giftBalance: row.giftBalance,
          seats: snapshot?.map((ticket) => ticket.seat) ?? [],
          tickets: Object.fromEntries(
            (snapshot ?? []).map((ticket) => [
              ticket.seat,
              {
                code: null,
                category: ticket.category,
                seatType: ticket.seatType,
                priceCents: ticket.priceCents,
              },
            ]),
          ),
        };

        for (const ticket of snapshot ?? []) {
          purchasedCodes.set(key + ':' + ticket.seat, ticket.code);
        }
        orders.set(key, order);
      }

      if (row.seat !== null && !row.cancelledAt) {
        if (row.ticketSnapshot === null) {
          order.seats.push(row.seat);
          order.tickets[row.seat] = { code: null };
        }
        const ticket = order.tickets[row.seat];
        if (ticket) {
          ticket.admitted = Boolean(row.admitted);
          const matches = row.ticketSnapshot === null ||
            purchasedCodes.get(key + ':' + row.seat) === row.ticketCode;
          ticket.code = !ticket.admitted && matches ? row.ticketCode : null;
        }
      }
    }

    return Array.from(orders.values());
  }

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
    const pricing = await readPricing(this.database.pool);
    return issueCheckoutWindow(movieId, sessionId, session.timeUntilShowtimeMs, pricing);
  }

  private async checkAgeRestriction(
    connection: PoolConnection,
    userId: number,
    movieId: number,
    sessionDate: string,
  ) {
    const [rows] = await connection.execute<RowDataPacket[]>(
      `
      SELECT
        m.age_rating AS ageRating,
        u.date_of_birth AS dateOfBirth,
        TIMESTAMPDIFF(
          YEAR,
          u.date_of_birth,
          ?
        ) AS age
      FROM users AS u
      CROSS JOIN movies AS m
      WHERE u.id = ? AND m.id = ?
      FOR UPDATE
      `,
      [sessionDate, userId, movieId],
    );

    const result = rows[0];

    if (!result) {
      throw new NotFoundException('User or movie not found');
    }

    if (result.ageRating === 'All') {
      return;
    }

    if (!result.dateOfBirth || result.age === null) {
      throw new ForbiddenException('DATE_OF_BIRTH_REQUIRED');
    }

    const minimumAge = parseInt(result.ageRating, 10);

    if (Number.isNaN(minimumAge)) {
      throw new BadRequestException('Invalid age rating');
    }

    if (result.age < minimumAge) {
      throw new ForbiddenException('AGE_RESTRICTION');
    }
  }

  async bookSeats(
    movieId: number,
    sessionId: number,
    orderId: unknown,
    seats: unknown,
    cancellationToken: unknown,
    checkoutToken: unknown,
    userId: number,
    categories: unknown = {},
    gift?: unknown,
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

    if (
      categories === null ||
      typeof categories !== 'object' ||
      Array.isArray(categories)
    ) {
      throw new BadRequestException('Invalid ticket categories');
    }

    const categoryBySeat: Record<string, TicketCategory> = {};

    for (const [seat, category] of Object.entries(categories)) {
      if (
        !seats.includes(seat) ||
        (category !== 'adult' && !discounts.some(value => value === category))
      ) {
        throw new BadRequestException('Invalid ticket categories');
      }

      categoryBySeat[seat] = category as TicketCategory;
    }

    const count = (type: TicketCategory) => Object.values(categoryBySeat).filter(value => value === type).length;
    if (count('parent') > count('child') || count('companion') > count('disability'))
      throw new BadRequestException('Missing qualifying ticket');

    const { expiresAt, pricing, legacy } = verifyCheckoutWindow(movieId, sessionId, checkoutToken);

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
        (order.userId !== userId ||
          order.cancelledAt ||
          order.cancellationTokenHash !== tokenHash)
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
        'SELECT seat, order_id AS orderId, ticket_code AS ticketCode FROM booked_seats WHERE session_id = ?',
        [sessionId],
      );
      const previous = booked.filter((seat) => seat.orderId === orderId);
      let ticketCodes: Record<string, string>;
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
        ticketCodes = Object.fromEntries(
          previous.flatMap(({ seat, ticketCode }) =>
            ticketCode ? [[seat, ticketCode]] : [],
          ),
        );
      } else {
        if (Date.now() >= expiresAt)
          throw new GoneException('Checkout time expired');

        await this.checkAgeRestriction(
          connection,
          userId,
          movieId,
          session.date,
        );

        if (booked.some(({ seat }) => selected.has(seat))) {
          throw new ConflictException('Some seats are already booked');
        }
        ticketCodes = Object.fromEntries(
          Array.from(selected, (seat) => [seat, randomUUID()]),
        );

        const ticketSnapshot = Array.from(selected, (seat) => {
          const rowId = seat.split('-')[0];
          const row = layout.find((item) => item.id === rowId);

          if (!row) {
            throw new BadRequestException('Invalid seat selection');
          }

          const category = categoryBySeat[seat] ?? 'adult';
          const seatType = row.specialSeats?.[Number(seat.split('-')[1])] ?? row.category;
          if (legacy && (seatType === 'superVip' || seatType === 'accessible' ||
            !['adult', 'child', 'student', 'senior'].includes(category))) {
            throw new GoneException('Checkout time expired');
          }
          const basePriceCents = seatType === 'vip' || seatType === 'superVip' ? pricing[seatType] : pricing.standard;
          const priceCents = basePriceCents - (category === 'adult' ? 0 : pricing[category]);

          return {
            seat,
            category,
            seatType,
            priceCents,
            code: ticketCodes[seat],
          };
        });

        const totalCents = ticketSnapshot.reduce(
          (total, ticket) => total + ticket.priceCents,
          0,
        );

        let giftCardId: number | null = null;
        let giftCents = 0;
        if (gift !== undefined) {
          if (!gift || typeof gift !== 'object' || !('id' in gift) || !('cents' in gift) ||
              typeof gift.id !== 'number' || !Number.isSafeInteger(gift.id) ||
              typeof gift.cents !== 'number' || !Number.isSafeInteger(gift.cents) || gift.cents <= 0) {
            throw new BadRequestException('Invalid gift payment');
          }
          giftCardId = gift.id;
          giftCents = gift.cents;
          // Check and debit under the same row lock. Never silently increase the cash portion.
          const [debit] = await connection.execute<ResultSetHeader>(
            `UPDATE gift_cards SET balance_cents = balance_cents - ?, refund_blocked = TRUE
             WHERE id = ? AND owner_id = ? AND transfer_hash IS NULL AND expires_at > NOW()
             AND refunded_at IS NULL
             AND LEAST(balance_cents, ?) = ?`,
            [giftCents, giftCardId, userId, totalCents, giftCents],
          );
          if (debit.affectedRows !== 1) throw new ConflictException('GIFT_UNAVAILABLE');
        }

        await connection.execute(
          `INSERT INTO booking_orders (
    session_id,
    order_id,
    cancellation_token_hash,
    user_id,
    ticket_snapshot,
    total_cents, gift_card_id, gift_cents, mail_status, mail_mode, mail_requested, mail_due
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NOW(), NOW())`,
          [
            sessionId,
            orderId,
            tokenHash,
            userId,
            JSON.stringify(ticketSnapshot),
            totalCents,
            giftCardId,
            giftCents,
            mailMode(),
          ],
        );

        await connection.query(
          'INSERT INTO booked_seats (session_id, seat, order_id, ticket_code) VALUES ?',
          [
            Object.entries(ticketCodes).map(([seat, code]) => [
              sessionId,
              seat,
              orderId,
              code,
            ]),
          ],
        );
      }

      return { orderId, ticketCodes };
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
    userId?: number,
  ) {
    if (
      !isUuid(orderId) ||
      (userId === undefined && !isUuid(cancellationToken))
    ) {
      throw new BadRequestException('Invalid booking cancellation');
    }

    return this.withBookingTransaction(async (connection) => {
      const [[session]] = await connection.execute<RowDataPacket[]>(
        'SELECT id FROM sessions WHERE id = ? AND movie_id = ? FOR UPDATE',
        [sessionId, movieId],
      );
      if (!session) throw new NotFoundException('Booking not found');

      const order = await this.findBookingOrder(connection, sessionId, orderId);
      if (!order) {
        throw new NotFoundException('Booking not found');
      }

      const allowed =
        userId !== undefined
          ? order.userId === userId
          : typeof cancellationToken === 'string' &&
          order.cancellationTokenHash === hashToken(cancellationToken);

      if (!allowed) {
        throw new NotFoundException('Booking not found');
      }
      if (order.cancelledAt) return;

      const [[cancellable]] = await connection.execute<RowDataPacket[]>(
        'SELECT id FROM sessions WHERE id = ? AND UNIX_TIMESTAMP(starts_at) >= UNIX_TIMESTAMP(NOW(6)) + 10800',
        [sessionId],
      );
      if (!cancellable)
        throw new ConflictException('Cancellation closes 3 hours before showtime');

      const [[usedTicket]] = await connection.execute<RowDataPacket[]>(
        'SELECT seat FROM booked_seats WHERE session_id = ? AND order_id = ? AND admitted_at IS NOT NULL LIMIT 1',
        [sessionId, orderId],
      );
      if (usedTicket)
        throw new UnprocessableEntityException(
          'A ticket from this order has already been used',
        );

      if (order.giftCardId) {
        await connection.execute(
          'UPDATE gift_cards SET balance_cents = balance_cents + ? WHERE id = ?',
          [order.giftCents, order.giftCardId],
        );
      }
      await connection.execute(
        'DELETE FROM booked_seats WHERE session_id = ? AND order_id = ?',
        [sessionId, orderId],
      );
      await connection.execute(
        `UPDATE booking_orders SET cancelled_at = NOW(), mail_status = 'pending',
         mail_mode = ?, mail_requested = NOW(), mail_due = NOW(), mail_attempts = 0,
         mail_claim = NULL WHERE session_id = ? AND order_id = ?`,
        [mailMode(), sessionId, orderId],
      );
    });
  }

  admitTicketWithStaffKey(staffKey: string | undefined, code: unknown) {
    const expectedKey = process.env.TICKET_STAFF_KEY;
    if (!expectedKey)
      throw new ServiceUnavailableException(
        'Ticket admission is not configured',
      );
    if (
      !staffKey ||
      !timingSafeEqual(
        Buffer.from(hashToken(staffKey), 'hex'),
        Buffer.from(hashToken(expectedKey), 'hex'),
      )
    ) {
      throw new UnauthorizedException('Invalid staff key');
    }
    return this.admitTicket(code);
  }

  async admitTicket(code: unknown) {
    if (!isUuid(code)) throw new BadRequestException('Invalid ticket code');

    const [[location]] = await this.database.pool.execute<
      (RowDataPacket & { sessionId: number })[]
    >(
      'SELECT session_id AS sessionId FROM booked_seats WHERE ticket_code = ?',
      [code],
    );
    if (!location) {
      const [[cancelled]] = await this.database.pool.execute<RowDataPacket[]>(
        `SELECT 1 FROM booking_orders WHERE cancelled_at IS NOT NULL
         AND JSON_CONTAINS(ticket_snapshot, JSON_OBJECT('code', ?)) LIMIT 1`,
        [code],
      );
      throw new NotFoundException(cancelled ? 'Ticket cancelled' : 'Ticket not found');
    }

    return this.withBookingTransaction(async (connection) => {
      await connection.execute(
        'SELECT id FROM sessions WHERE id = ? FOR UPDATE',
        [location.sessionId],
      );
      const [[ticket]] = await connection.execute<AdmissionRow[]>(
        `SELECT b.seat, m.title AS movieTitle, o.ticket_snapshot AS ticketSnapshot,
                DATE_FORMAT(s.starts_at - INTERVAL 30 MINUTE, '%d.%m.%Y %H:%i') AS opensAt,
                COALESCE(h.display_name, h.name) AS hallName,
                c.name AS cinemaName, c.city AS cinemaCity,
                DATE_FORMAT(s.starts_at, '%d.%m.%Y %H:%i') AS sessionTime,
                b.admitted_at AS admittedAt,
                NOW() >= s.starts_at - INTERVAL 30 MINUTE AS admissionOpen,
                NOW() >= DATE_ADD(s.starts_at, INTERVAL m.duration MINUTE) AS admissionClosed
         FROM booked_seats b
         JOIN booking_orders o ON o.session_id = b.session_id AND o.order_id = b.order_id
           AND o.cancelled_at IS NULL
         JOIN sessions s ON s.id = b.session_id
         JOIN movies m ON m.id = s.movie_id
         JOIN halls h ON h.id = s.hall_id
         LEFT JOIN cinemas c ON c.id = h.cinema_id
         WHERE b.session_id = ? AND b.ticket_code = ?`,
        [location.sessionId, code],
      );
      if (!ticket) throw new NotFoundException('Ticket not found or cancelled');
      if (ticket.admittedAt) throw new ConflictException('Ticket already used');
      if (!ticket.admissionOpen)
        throw new GoneException({
          message: 'Admission opens 30 minutes before showtime',
          opensAt: ticket.opensAt,
        });
      if (ticket.admissionClosed)
        throw new GoneException('The screening has ended');

      const snapshot: StoredTicket[] | null =
        typeof ticket.ticketSnapshot === 'string'
          ? JSON.parse(ticket.ticketSnapshot)
          : ticket.ticketSnapshot;
      const details = snapshot?.find((item) => item.seat === ticket.seat);
      // Older orders predate snapshots. For newer orders both records must agree.
      if (ticket.ticketSnapshot !== null && details?.code !== code.toLowerCase())
        throw new NotFoundException('Ticket not found');
      await connection.execute(
        'UPDATE booked_seats SET admitted_at = NOW() WHERE ticket_code = ?',
        [code],
      );
      const {
        movieTitle,
        hallName,
        cinemaName,
        cinemaCity,
        sessionTime,
        seat,
      } = ticket;
      return {
        category: details?.category,
        seatType: details?.seatType,
        movieTitle,
        hallName,
        cinemaName,
        cinemaCity,
        sessionTime,
        seat,
      };
    });
  }

  private async findBookingOrder(
    connection: PoolConnection,
    sessionId: number,
    orderId: string,
  ) {
    const [[order]] = await connection.execute<BookingOrderRow[]>(
      'SELECT user_id AS userId, cancellation_token_hash AS cancellationTokenHash, cancelled_at AS cancelledAt, gift_card_id AS giftCardId, gift_cents AS giftCents FROM booking_orders WHERE session_id = ? AND order_id = ?',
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

  async findReviews(movieId: number) {
    const [reviews] = await this.database.pool.execute<
      (RowDataPacket & {
        id: number;
        authorName: string;
        text: string;
        createdAt: string | null;
        rating: number | null;
        containsSpoilers: number;
      })[]
    >(
      `SELECT id, author_name AS authorName, text, rating, contains_spoilers AS containsSpoilers,
              DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt
       FROM reviews WHERE movie_id = ? ORDER BY id DESC`,
      [movieId],
    );
    return reviews.map((review) => ({
      ...review,
      containsSpoilers: Boolean(review.containsSpoilers),
    }));
  }

  async addReview(
    movieId: number,
    user: { id: number; name: string | null },
    input: { text: unknown; rating: unknown; containsSpoilers: unknown },
  ) {
    const text = typeof input.text === 'string' ? input.text.trim() : '';
    if (!text || text.length > 2000) {
      throw new BadRequestException('Review must contain 1 to 2000 characters');
    }
    const { rating, containsSpoilers = false } = input;
    if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new BadRequestException('Rating must be a whole number from 1 to 5');
    }
    if (typeof containsSpoilers !== 'boolean') {
      throw new BadRequestException('Spoiler flag must be a boolean');
    }

    const authorName = user.name?.trim() ?? '';
    const createdAt = new Date().toISOString().slice(0, 19);
    const [result] = await this.database.pool.execute<ResultSetHeader>(
      `INSERT INTO reviews (movie_id, user_id, author_name, text, created_at, rating, contains_spoilers)
       SELECT id, ?, ?, ?, ?, ?, ? FROM movies WHERE id = ?`,
      [user.id, authorName, text, createdAt.replace('T', ' '), rating, containsSpoilers, movieId],
    );
    if (!result.affectedRows) throw new NotFoundException('Movie not found');
    return { id: result.insertId, authorName, text, createdAt: `${createdAt}Z`, rating, containsSpoilers };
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

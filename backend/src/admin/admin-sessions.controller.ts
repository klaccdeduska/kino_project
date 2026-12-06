import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, Header, HttpCode,
  NotFoundException, Param, ParseIntPipe, Post, Query, UseGuards,
} from '@nestjs/common';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service';
import { selectSessions, type SessionRow } from '../movies/movies.service';
import { AdminGuard } from './admin.guard';
import { withScheduleTransaction } from './schedule-transaction';

const hasBookingHistory = `(
  EXISTS (SELECT 1 FROM booking_orders o WHERE o.session_id = s.id)
  OR EXISTS (SELECT 1 FROM booked_seats b WHERE b.session_id = s.id)
)`;

function positiveId(value: unknown, name: string) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 2_147_483_647) {
    throw new BadRequestException(`Invalid ${name}`);
  }
  return value;
}

function text(value: unknown, name: string, limit: number) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > limit) {
    throw new BadRequestException(`Invalid ${name}`);
  }
  return value.trim();
}

function localStart(date: unknown, time: unknown) {
  if (typeof date !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) ||
      typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new BadRequestException('Enter a valid screening date and time');
  }
  const parsed = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new BadRequestException('Enter a valid screening date');
  }
  return `${date} ${time}:00`;
}

@Controller('api/admin/sessions')
@UseGuards(AdminGuard)
export class AdminSessionsController {
  constructor(private readonly database: DatabaseService) {}

  @Get('halls')
  @Header('Cache-Control', 'no-store')
  async halls() {
    const [halls] = await this.database.pool.query<RowDataPacket[]>(
      `SELECT h.id,
              CONCAT_WS(' · ', c.name, c.city, COALESCE(h.display_name, h.name)) AS name,
              c.name AS cinemaName,
              c.city AS cinemaCity,
              COALESCE(h.display_name, h.name) AS hallName,
              h.supports_3d AS supports3d
       FROM halls h LEFT JOIN cinemas c ON c.id = h.cinema_id
       WHERE h.id = (SELECT MIN(other.id) FROM halls other WHERE other.name = h.name)
       ORDER BY c.id, h.id`,
    );
    return halls;
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Query('movieId', ParseIntPipe) movieIdValue: number) {
    const movieId = positiveId(movieIdValue, 'movie ID');
    const [rows] = await this.database.pool.execute<(SessionRow & { hasBookings: number })[]>(`
      SELECT s.*, ${hasBookingHistory} AS hasBookings FROM (
        ${selectSessions()} WHERE s.movie_id = ? AND s.starts_at > NOW()
      ) s ORDER BY s.date, s.time, s.id
    `, [movieId]);
    return rows.map(session => ({ ...session, hasBookings: Boolean(session.hasBookings) }));
  }

  @Get('table')
  @Header('Cache-Control', 'no-store')
  async table(@Query('page') value?: string) {
    const page = positiveId(value === undefined || /^\d+$/.test(value) ? Number(value ?? 1) : NaN, 'page');
    const limit = 50;
    const [rows] = await this.database.pool.execute<(SessionRow & {
      movieTitle: string; hasBookings: number; upcoming: number;
    })[]>(`
      SELECT s.*, m.title AS movieTitle, ${hasBookingHistory} AS hasBookings,
             original.starts_at > NOW() AS upcoming
      FROM (${selectSessions()}) s
      JOIN movies m ON m.id = s.movieId
      JOIN sessions original ON original.id = s.id
      WHERE m.title NOT LIKE '[LOAD]%'
      ORDER BY upcoming DESC,
        CASE WHEN original.starts_at > NOW() THEN original.starts_at END ASC,
        original.starts_at DESC, s.id
      LIMIT ? OFFSET ?
    `, [limit + 1, (page - 1) * limit]);
    return {
      rows: rows.slice(0, limit).map(row => ({
        ...row, hasBookings: Boolean(row.hasBookings), upcoming: Boolean(row.upcoming),
      })),
      hasNext: rows.length > limit,
    };
  }

  @Post()
  async create(@Body() body: Record<string, unknown> | undefined) {
    const input = body ?? {};
    const movieId = positiveId(input.movieId, 'movie ID');
    const hallId = positiveId(input.hallId, 'hall ID');
    const startsAt = localStart(input.date, input.time);
    const language = text(input.language, 'language', 50);
    const subtitles = input.subtitles == null || input.subtitles === ''
      ? null : text(input.subtitles, 'subtitles', 100);
    return withScheduleTransaction(this.database.pool, async connection => {
      const [[movie]] = await connection.execute<(RowDataPacket & { duration: number })[]>(
        "SELECT duration FROM movies WHERE id = ? AND title NOT LIKE '[LOAD]%'", [movieId],
      );
      if (!movie) throw new NotFoundException('Movie not found');
      const [[hall]] = await connection.execute<(RowDataPacket & { name: string; supports3d: number })[]>(
        'SELECT name, supports_3d AS supports3d FROM halls WHERE id = ?', [hallId],
      );
      if (!hall) throw new NotFoundException('Hall not found');
      const format = hall.supports3d ? '3D' : text(input.format, 'format', 20);
      if (/\b3D\b/i.test(format) && !hall.supports3d) {
        throw new BadRequestException('Select a 3D hall for a 3D screening');
      }
      const [[start]] = await connection.execute<RowDataPacket[]>(
        'SELECT CAST(? AS DATETIME) > NOW() AS upcoming', [startsAt],
      );
      if (!Number(start.upcoming)) throw new BadRequestException('The screening must start in the future');
      const [conflicts] = await connection.execute<RowDataPacket[]>(`
        SELECT s.id FROM sessions s
        JOIN halls h ON h.id = s.hall_id
        JOIN movies m ON m.id = s.movie_id
        WHERE h.name = ?
          AND s.starts_at < DATE_ADD(?, INTERVAL ? MINUTE)
          AND DATE_ADD(s.starts_at, INTERVAL m.duration MINUTE) > ?
        LIMIT 1
      `, [hall.name, startsAt, movie.duration, startsAt]);
      if (conflicts.length) throw new ConflictException('The hall is occupied during this screening');
      const [result] = await connection.execute<ResultSetHeader>(
        'INSERT INTO sessions (movie_id, hall_id, starts_at, language, subtitles, format) VALUES (?, ?, ?, ?, ?, ?)',
        [movieId, hallId, startsAt, language, subtitles, format],
      );
      return { id: result.insertId };
    });
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) idValue: number) {
    const id = positiveId(idValue, 'session ID');
    await withScheduleTransaction(this.database.pool, async connection => {
      // Ticket purchase and cancellation lock the same session row.
      const [[session]] = await connection.execute<RowDataPacket[]>(`
        SELECT s.movie_id, h.name AS hall_name, CAST(s.starts_at AS CHAR) AS starts_at,
               s.starts_at > NOW() AS upcoming
        FROM sessions s JOIN halls h ON h.id = s.hall_id
        WHERE s.id = ? FOR UPDATE
      `, [id]);
      if (!session) throw new NotFoundException('Session not found');
      if (!Number(session.upcoming)) throw new ConflictException('The session has already started');
      const [[history]] = await connection.execute<RowDataPacket[]>(
        `SELECT ${hasBookingHistory} AS has_bookings FROM sessions s WHERE s.id = ?`, [id],
      );
      if (Number(history.has_bookings)) throw new ConflictException('The session has booking history');

      await connection.execute(`
        INSERT INTO removed_sessions (movie_id, hall_name, starts_at) VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE movie_id = VALUES(movie_id)
      `, [session.movie_id, session.hall_name, session.starts_at]);
      await connection.execute('DELETE FROM sessions WHERE id = ?', [id]);
    });
  }
}

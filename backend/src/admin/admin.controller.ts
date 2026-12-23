import { readPricing, validatePricing, type TicketPricing } from '../movies/ticket-pricing';
import { BadRequestException, Body, Controller, Get, Header, Put, Query, UseGuards } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service';
import { AdminGuard } from './admin.guard';
import { summarizeScreenings, type ScreeningStatisticsRow } from './cinema-statistics';

interface OverviewRow extends RowDataPacket {
  movies: number;
  upcomingSessions: number;
  users: number;
}

@Controller('api/admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly database: DatabaseService) {}

  @Get('pricing')
  @Header('Cache-Control', 'no-store')
  pricing() {
    return readPricing(this.database.pool);
  }

  @Put('pricing')
  async updatePricing(@Body() body: Partial<TicketPricing> | null) {
    const pricing = validatePricing(body);
    const { standard, vip, child, student, senior, superVip, pregnancy, parent, disability, companion } = pricing;
    await this.database.pool.execute(
      `INSERT INTO ticket_pricing (id, standard, vip, child, student, senior, super_vip, pregnancy, parent, disability, companion)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE standard = VALUES(standard), vip = VALUES(vip),
         child = VALUES(child), student = VALUES(student), senior = VALUES(senior),
         super_vip = VALUES(super_vip), pregnancy = VALUES(pregnancy), parent = VALUES(parent),
         disability = VALUES(disability), companion = VALUES(companion)`,
      [standard, vip, child, student, senior, superVip, pregnancy, parent, disability, companion],
    );
    return pricing;
  }

  @Get('overview')
  @Header('Cache-Control', 'no-store')
  async overview() {
    const [[overview]] = await this.database.pool.query<OverviewRow[]>(`
      SELECT
        (SELECT COUNT(*) FROM movies WHERE title NOT LIKE '[LOAD]%') AS movies,
        (SELECT COUNT(*) FROM sessions s JOIN movies m ON m.id = s.movie_id
         WHERE s.starts_at > NOW() AND m.title NOT LIKE '[LOAD]%') AS upcomingSessions,
        (SELECT COUNT(*) FROM users) AS users
    `);
    return overview;
  }

  @Get('statistics')
  @Header('Cache-Control', 'no-store')
  async statistics(@Query('period') period = 'past') {
    if (period !== 'past' && period !== 'upcoming') {
      throw new BadRequestException('Unknown statistics period');
    }
    const timeRange = period === 'past'
      ? 's.starts_at >= NOW() - INTERVAL 30 DAY AND s.starts_at <= NOW()'
      : 's.starts_at > NOW() AND s.starts_at <= NOW() + INTERVAL 30 DAY';
    const [rows] = await this.database.pool.query<ScreeningStatisticsRow[]>(`
      SELECT m.id AS movieId, m.title AS movieTitle,
        (SELECT MIN(other.id) FROM halls other WHERE other.name = h.name) AS hallId,
        COALESCE(h.display_name, h.name) AS hallName, c.name AS cinemaName, HOUR(s.starts_at) AS startHour,
        (SELECT COALESCE(SUM(layout.seats), 0)
         FROM JSON_TABLE(h.seat_layout, '$[*]' COLUMNS (seats INT PATH '$.seatCount')) layout) AS capacity,
        (SELECT COUNT(*) FROM booked_seats b WHERE b.session_id = s.id) AS booked
      FROM sessions s JOIN movies m ON m.id = s.movie_id
      JOIN halls h ON h.id = s.hall_id LEFT JOIN cinemas c ON c.id = h.cinema_id
      WHERE m.title NOT LIKE '[LOAD]%' AND ${timeRange}
    `);
    return summarizeScreenings(rows);
  }
}

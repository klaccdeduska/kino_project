import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service';
import { AdminGuard } from './admin.guard';

interface OverviewRow extends RowDataPacket {
  movies: number;
  upcomingSessions: number;
  users: number;
}

@Controller('api/admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly database: DatabaseService) {}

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
}

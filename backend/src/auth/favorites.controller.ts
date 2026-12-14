import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Put,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service';
import { AuthService } from './auth.service';

// Upcoming releases have a slug until they enter the database catalogue.
function target(key: string) {
  if (/^[1-9]\d{0,9}$/.test(key) && Number(key) <= 2147483647) {
    return [Number(key), null] as const;
  }
  if (/^(minecraft|american-psycho|morbius|evangelion-[123])$/.test(key)) {
    return [null, key] as const;
  }
  throw new BadRequestException('Invalid movie');
}

@Controller('api/favorites')
export class FavoritesController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: DatabaseService,
  ) {}

  @Get()
  async list(@Req() request: Request) {
    const user = await this.auth.me(request);
    const [rows] = await this.db.pool.execute<RowDataPacket[]>(
      'SELECT movie_id, upcoming_slug FROM favorites WHERE user_id = ? ORDER BY id DESC',
      [user.id],
    );
    return rows.map((row) => String(row.movie_id ?? row.upcoming_slug));
  }

  @Put(':key')
  async add(@Req() request: Request, @Param('key') key: string) {
    const user = await this.auth.me(request);
    const [movieId, slug] = target(key);
    try {
      await this.db.pool.execute(
        'INSERT INTO favorites (user_id, movie_id, upcoming_slug) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE id = id',
        [user.id, movieId, slug],
      );
    } catch (error) {
      if (
        error instanceof Error &&
        'code' in error &&
        error.code === 'ER_NO_REFERENCED_ROW_2'
      ) {
        throw new NotFoundException('Movie not found');
      }
      throw error;
    }
    return { saved: true };
  }

  @Delete(':key')
  async remove(@Req() request: Request, @Param('key') key: string) {
    const user = await this.auth.me(request);
    await this.db.pool.execute(
      'DELETE FROM favorites WHERE user_id = ? AND (movie_id = ? OR upcoming_slug = ?)',
      [user.id, ...target(key)],
    );
    return { saved: false };
  }
}

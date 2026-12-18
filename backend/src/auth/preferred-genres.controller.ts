import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Put,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service';
import { AuthService } from './auth.service';

interface GenreRow extends RowDataPacket {
  genre: string;
}

@Controller('api/preferred-genres')
export class PreferredGenresController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: DatabaseService,
  ) {}

  private async getAvailableGenres(): Promise<string[]> {
    const [rows] = await this.db.pool.execute<GenreRow[]>(
      'SELECT DISTINCT genre FROM movies',
    );

    const genres = rows.flatMap((row) =>
      row.genre
        .split(/[\/,]/)
        .map((genre) => genre.trim())
        .filter((genre) => genre.length > 0 && genre.length <= 100),
    );

    return [...new Set(genres)].sort();
  }

  @Get()
  async getPreferredGenres(@Req() request: Request) {
    const user = await this.auth.me(request);

    const availableGenres = await this.getAvailableGenres();

    const [rows] = await this.db.pool.execute<GenreRow[]>(
      `SELECT genre
       FROM user_preferred_genres
       WHERE user_id = ?
       ORDER BY genre`,
      [user.id],
    );

    return {
      availableGenres,
      preferredGenres: rows.map((row) => row.genre),
    };
  }

  @Put()
  async updatePreferredGenres(
    @Req() request: Request,
    @Body('genres') genres: unknown,
  ) {
    const user = await this.auth.me(request);

    if (
      !Array.isArray(genres) ||
      !genres.every(
        (genre): genre is string =>
          typeof genre === 'string' &&
          genre.trim().length > 0 &&
          genre.length <= 100,
      )
    ) {
      throw new BadRequestException('Invalid genres');
    }

    const uniqueGenres = [
      ...new Set(genres.map((genre) => genre.trim())),
    ];

    const availableGenres = await this.getAvailableGenres();

    if (uniqueGenres.some((genre) => !availableGenres.includes(genre))) {
      throw new BadRequestException('Unknown genre');
    }

    const connection = await this.db.pool.getConnection();

    try {
      await connection.beginTransaction();

      await connection.execute(
        'SELECT id FROM users WHERE id = ? FOR UPDATE',
        [user.id],
      );

      await connection.execute(
        'DELETE FROM user_preferred_genres WHERE user_id = ?',
        [user.id],
      );

      for (const genre of uniqueGenres) {
        await connection.execute(
          `INSERT INTO user_preferred_genres (user_id, genre)
           VALUES (?, ?)`,
          [user.id, genre],
        );
      }

      await connection.commit();

      return {
        preferredGenres: uniqueGenres,
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}
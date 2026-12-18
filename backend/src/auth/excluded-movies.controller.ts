import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseIntPipe,
  Put,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service';
import { AuthService } from './auth.service';

interface ExcludedMovieRow extends RowDataPacket {
  id: number;
  title: string;
  poster: string | null;
  genre: string;
  releaseYear: number;
  createdAt: Date;
}

@Controller('api/excluded-movies')
export class ExcludedMoviesController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: DatabaseService,
  ) {}

  @Get()
  async getExcludedMovies(@Req() request: Request) {
    const user = await this.auth.me(request);

    const [rows] = await this.db.pool.execute<ExcludedMovieRow[]>(
      `SELECT
         m.id,
         m.title,
         m.poster_url AS poster,
         m.genre,
         m.release_year AS releaseYear,
         e.created_at AS createdAt
       FROM user_excluded_movies AS e
       JOIN movies AS m ON m.id = e.movie_id
       WHERE e.user_id = ?
       ORDER BY e.created_at DESC, m.id DESC`,
      [user.id],
    );

    return rows;
  }

  @Put(':movieId')
  @HttpCode(204)
  async excludeMovie(
    @Req() request: Request,
    @Param('movieId', ParseIntPipe) movieId: number,
  ) {
    const user = await this.auth.me(request);

    if (movieId <= 0 || !Number.isSafeInteger(movieId)) {
      throw new BadRequestException('Invalid movie ID');
    }

    const [movies] = await this.db.pool.execute<RowDataPacket[]>(
      'SELECT id FROM movies WHERE id = ?',
      [movieId],
    );

    if (!movies.length) {
      throw new NotFoundException('Movie not found');
    }

    await this.db.pool.execute(
      `INSERT INTO user_excluded_movies (user_id, movie_id)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE movie_id = movie_id`,
      [user.id, movieId],
    );
  }

  @Delete(':movieId')
  @HttpCode(204)
  async removeExclusion(
    @Req() request: Request,
    @Param('movieId', ParseIntPipe) movieId: number,
  ) {
    const user = await this.auth.me(request);

    if (movieId <= 0 || !Number.isSafeInteger(movieId)) {
      throw new BadRequestException('Invalid movie ID');
    }

    await this.db.pool.execute(
      `DELETE FROM user_excluded_movies
       WHERE user_id = ? AND movie_id = ?`,
      [user.id, movieId],
    );
  }
}
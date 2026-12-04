import {
  BadRequestException, Body, ConflictException, Controller, NotFoundException, Param,
  ParseIntPipe, Post, Put, UploadedFiles, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service';
import { AdminGuard } from './admin.guard';
import {
  artworkFields, maxArtworkSize, saveWithArtwork, type ArtworkFiles,
} from './movie-artwork';

const artworkUpload = {
  limits: { fileSize: maxArtworkSize, files: 2, fields: 9, fieldSize: 32_000 },
};

function text(value: unknown, name: string, maxLength: number) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > maxLength) {
    throw new BadRequestException(`${name} must contain 1–${maxLength} characters`);
  }
  return value.trim();
}

function integer(value: unknown, name: string, min: number, max: number) {
  const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new BadRequestException(`${name} must be between ${min} and ${max}`);
  }
  return number;
}

function trailerUrl(value: unknown) {
  if (value === undefined || value === '') return null;
  try {
    const url = new URL(text(value, 'Trailer', 1000));
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password &&
        url.href.length <= 1000) return url.href;
  } catch {
    // Report the same validation message for invalid or unsupported URLs.
  }
  throw new BadRequestException('Trailer must be an HTTP or HTTPS URL');
}

function movieValues(body: Record<string, unknown> | undefined) {
  const draft = body ?? {};
  const title = text(draft.title, 'Title', 255);
  const ageRating = text(draft.ageRating, 'Age rating', 20);
  if (title.toUpperCase().startsWith('[LOAD]')) throw new BadRequestException('Invalid title');
  if (!['All', '6+', '9+', '12+', '15+', '18+'].includes(ageRating)) {
    throw new BadRequestException('Invalid age rating');
  }
  return [
    title, text(draft.genre, 'Genres', 255), integer(draft.duration, 'Duration', 1, 1440),
    text(draft.description, 'Description', 8000), text(draft.shortDescription, 'Short description', 120),
    integer(draft.releaseYear, 'Release year', 1800, 2100),
    text(draft.director, 'Director', 255), ageRating, trailerUrl(draft.trailer),
  ] as const;
}

@Controller('api/admin/movies')
@UseGuards(AdminGuard)
export class AdminMoviesController {
  constructor(private readonly database: DatabaseService) {}

  @Post()
  @UseInterceptors(FileFieldsInterceptor(artworkFields, artworkUpload))
  create(@Body() body: Record<string, unknown>, @UploadedFiles() uploads?: ArtworkFiles) {
    const values = movieValues(body);
    if (!uploads?.poster?.length || !uploads.backdrop?.length) {
      throw new BadRequestException('A poster and a backdrop are required');
    }
    return saveWithArtwork(uploads, async artwork => {
      const [result] = await this.database.pool.execute<ResultSetHeader>(`
        INSERT INTO movies (title, genre, duration, description, short_description, release_year,
          director, age_rating, trailer_url, poster_url, backdrop_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [...values, artwork.poster!, artwork.backdrop!]);
      return { id: result.insertId };
    });
  }

  @Put(':id')
  @UseInterceptors(FileFieldsInterceptor(artworkFields, artworkUpload))
  update(@Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>,
    @UploadedFiles() uploads?: ArtworkFiles) {
    const values = movieValues(body);
    return saveWithArtwork(uploads ?? {}, async artwork => {
      const connection = await this.database.pool.getConnection();
      let locked = false;
      try {
        const [[lock]] = await connection.query<RowDataPacket[]>(
          "SELECT GET_LOCK(CONCAT(DATABASE(), ':demo-sessions'), 10) AS acquired",
        );
        locked = Number(lock.acquired) === 1;
        if (!locked) throw new ConflictException('The schedule is being updated');
        await connection.beginTransaction();
        const [[movie]] = await connection.execute<(RowDataPacket & { duration: number })[]>(
          "SELECT duration FROM movies WHERE id = ? AND title NOT LIKE '[LOAD]%' FOR UPDATE", [id],
        );
        if (!movie) throw new NotFoundException('Movie not found');
        const newDuration = values[2];
        if (newDuration > movie.duration) {
          const [conflicts] = await connection.execute<RowDataPacket[]>(`
            SELECT s.id
            FROM sessions s JOIN halls h ON h.id = s.hall_id
            JOIN halls next_hall ON next_hall.name = h.name
            JOIN sessions next ON next.hall_id = next_hall.id
            WHERE s.movie_id = ?
              AND next.starts_at > NOW()
              AND next.starts_at >= DATE_ADD(s.starts_at, INTERVAL ? MINUTE)
              AND next.starts_at < DATE_ADD(s.starts_at, INTERVAL ? MINUTE)
            LIMIT 1
          `, [id, movie.duration, newDuration]);
          if (conflicts.length) throw new ConflictException('Runtime would overlap another screening');
        }
        await connection.execute(`
          UPDATE movies SET title = ?, genre = ?, duration = ?, description = ?, short_description = ?,
            release_year = ?, director = ?, age_rating = ?, trailer_url = ?,
            poster_url = COALESCE(?, poster_url), backdrop_url = COALESCE(?, backdrop_url)
          WHERE id = ?
        `, [...values, artwork.poster ?? null, artwork.backdrop ?? null, id]);
        await connection.commit();
        return { id };
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        try {
          if (locked) await connection.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':demo-sessions'))");
          connection.release();
        } catch {
          connection.destroy();
        }
      }
    });
  }
}

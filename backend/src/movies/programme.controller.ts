import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { MoviesService } from './movies.service';

@Controller('api/programme')
export class ProgrammeController {
  constructor(private readonly movies: MoviesService) {}

  @Get()
  list(@Query('date') date: string) {
    const instant = new Date(`${date}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(instant.getTime()) ||
      instant.toISOString().slice(0, 10) !== date) {
      throw new BadRequestException('Expected a valid date (YYYY-MM-DD)');
    }

    return this.movies.findProgramme(date);
  }
}

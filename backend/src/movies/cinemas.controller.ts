import { Controller, Get } from '@nestjs/common';
import { MoviesService } from './movies.service';

@Controller('api/cinemas')
export class CinemasController {
  constructor(private readonly movies: MoviesService) {}

  @Get()
  list() {
    return this.movies.findCinemas();
  }
}

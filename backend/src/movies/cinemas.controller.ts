import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { MoviesService } from './movies.service';

@Controller('api/cinemas')
export class CinemasController {
  constructor(private readonly movies: MoviesService) {}

  @Get()
  list() {
    return this.movies.findCinemas();
  }

  @Get(':cinemaId/halls/:hallId/sessions')
  listHallSessions(
    @Param('cinemaId', ParseIntPipe) cinemaId: number,
    @Param('hallId', ParseIntPipe) hallId: number,
  ) {
    return this.movies.findHallSessions(cinemaId, hallId);
  }
}

import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { MoviesService } from './movies.service';

@Controller('api/tickets')
export class TicketsController {
  constructor(private readonly movies: MoviesService) {}

  @Post('admit')
  @HttpCode(200)
  admit(
    @Headers('x-ticket-staff-key') staffKey: string | undefined,
    @Body('code') code: unknown,
  ) {
    return this.movies.admitTicket(staffKey, code);
  }
}

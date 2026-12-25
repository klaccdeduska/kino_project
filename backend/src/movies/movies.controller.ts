import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Req,
} from '@nestjs/common';

import { MoviesService } from './movies.service';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service';

@Controller('api/movies')
export class MoviesController {
  constructor(
    private readonly movies: MoviesService,
    private readonly auth: AuthService,
  ) { }

  @Get()
  findAll() {
    return this.movies.findAll();
  }

  @Get(':id/sessions/:sessionId')
  async findSession(
    @Param('id', ParseIntPipe) movieId: number,
    @Param('sessionId', ParseIntPipe) sessionId: number,
  ) {
    const session = await this.movies.findSession(movieId, sessionId);
    if (!session) throw new NotFoundException('Session not found');
    return session;
  }

  @Get(':id/sessions')
  findSessions(@Param('id', ParseIntPipe) movieId: number) {
    return this.movies.findSessions(movieId);
  }

  @Get(':id/reviews')
  findReviews(@Param('id', ParseIntPipe) movieId: number) {
    return this.movies.findReviews(movieId);
  }

  @Post(':id/reviews')
  async addReview(
    @Param('id', ParseIntPipe) movieId: number,
    @Body('text') text: unknown,
    @Body('rating') rating: unknown,
    @Body('containsSpoilers') containsSpoilers: unknown,
    @Req() request: Request,
  ) {
    const user = await this.auth.me(request);
    return this.movies.addReview(movieId, user, { text, rating, containsSpoilers });
  }

  @Post(':id/sessions/:sessionId/bookings')
  async bookSeats(
    @Param('id', ParseIntPipe) movieId: number,
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @Body('orderId') orderId: unknown,
    @Body('seats') seats: unknown,
    @Body('cancellationToken') cancellationToken: unknown,
    @Body('checkoutToken') checkoutToken: unknown,
    @Req() request: Request,
    @Body('categories') categories: unknown,
    @Body('gift') gift: unknown,
  ) {
    const user = await this.auth.me(request);

    return this.movies.bookSeats(
      movieId,
      sessionId,
      orderId,
      seats,
      cancellationToken,
      checkoutToken,
      user.id,
      categories,
      gift,
    );
  }

  @Post(':id/sessions/:sessionId/checkout')
  startCheckout(
    @Param('id', ParseIntPipe) movieId: number,
    @Param('sessionId', ParseIntPipe) sessionId: number,
  ) {
    return this.movies.startCheckout(movieId, sessionId);
  }

  @Post(':id/sessions/:sessionId/bookings/:orderId/cancel')
  @HttpCode(204)
  cancelBooking(
    @Param('id', ParseIntPipe) movieId: number,
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @Param('orderId') orderId: string,
    @Body('cancellationToken') cancellationToken: unknown,
  ) {
    return this.movies.cancelBooking(
      movieId,
      sessionId,
      orderId,
      cancellationToken,
    );
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    const movie = await this.movies.findOne(id);
    if (!movie) throw new NotFoundException('Movie not found');
    return movie;
  }
}

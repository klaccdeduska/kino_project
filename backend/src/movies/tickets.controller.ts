import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Req,
  NotFoundException,
  Param,
  ParseIntPipe,
} from '@nestjs/common';
import type { Request } from 'express';
import { MoviesService } from './movies.service';
import { AuthService } from '../auth/auth.service';
import { TicketDelivery } from '../mail/ticket-delivery';
import { mailMode } from '../mail/mail.service';



@Controller('api/tickets')
export class TicketsController {
  constructor(
    private readonly movies: MoviesService,
    private readonly auth: AuthService,
    private readonly delivery: TicketDelivery,
  ) { }

  @Get('mail-mode')
  deliveryMode() {
    return { mode: mailMode() };
  }

  @Post('my/:sessionId/:orderId/resend')
  @HttpCode(202)
  async resend(
    @Req() request: Request,
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @Param('orderId') orderId: string,
  ) {
    const user = await this.auth.me(request);
    await this.delivery.resend(sessionId, orderId, user.id);
    return { mailStatus: 'pending', mailMode: mailMode() };
  }

  @Get('my')
  async findMyTickets(@Req() request: Request) {
    const user = await this.auth.me(request);
    return this.movies.findUserOrders(user.id);
  }

  @Get('my/:sessionId/:orderId')
  async findMyOrder(
    @Req() request: Request,
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @Param('orderId') orderId: string,
  ) {
    const user = await this.auth.me(request);
    const orders = await this.movies.findUserOrders(user.id, { sessionId, orderId });

    const order = orders.find(
      (item) => item.sessionId === sessionId && item.id === orderId,
    );

    if (!order) {
      throw new NotFoundException('Booking not found');
    }

    return order;
  }

  @Post('my/:sessionId/:orderId/cancel')
  @HttpCode(204)
  async cancelMyOrder(
    @Req() request: Request,
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @Param('orderId') orderId: string,
  ) {
    const user = await this.auth.me(request);
    const orders = await this.movies.findUserOrders(user.id, { sessionId, orderId });

    const order = orders.find(
      (item) => item.sessionId === sessionId && item.id === orderId,
    );

    if (!order) {
      throw new NotFoundException('Booking not found');
    }

    await this.movies.cancelBooking(
      order.movieId,
      sessionId,
      orderId,
      undefined,
      user.id,
    );
  }

  @Post('admit')
  @HttpCode(200)
  admit(
    @Headers('x-ticket-staff-key') staffKey: string | undefined,
    @Body('code') code: unknown,
  ) {
    return this.movies.admitTicketWithStaffKey(staffKey, code);
  }

  @Post('admit/admin')
  @HttpCode(200)
  async admitAsAdministrator(@Req() request: Request, @Body('code') code: unknown) {
    await this.auth.requireAdministrator(request);
    return this.movies.admitTicket(code);
  }
}

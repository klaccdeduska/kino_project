import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { MoviesController } from './movies.controller';
import { MoviesService } from './movies.service';
import { MailModule } from '../mail/mail.module';
import { TicketDelivery } from '../mail/ticket-delivery';
import { TicketsController } from './tickets.controller';
import { AuthModule } from '../auth/auth.module';
import { CinemasController } from './cinemas.controller';
import { ProgrammeController } from './programme.controller';

@Module({
  imports: [DatabaseModule, AuthModule, MailModule],
  controllers: [MoviesController, TicketsController, CinemasController, ProgrammeController],
  providers: [MoviesService, TicketDelivery],
})
export class MoviesModule {}

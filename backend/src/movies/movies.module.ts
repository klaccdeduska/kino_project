import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { MoviesController } from './movies.controller';
import { MoviesService } from './movies.service';
import { TicketsController } from './tickets.controller';
import { AuthModule } from '../auth/auth.module';
import { CinemasController } from './cinemas.controller';
import { ProgrammeController } from './programme.controller';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [MoviesController, TicketsController, CinemasController, ProgrammeController],
  providers: [MoviesService],
})
export class MoviesModule {}

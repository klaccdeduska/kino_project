import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { AdminAccountsController } from './admin-accounts.controller';
import { AdminController } from './admin.controller';
import { AdminGuard } from './admin.guard';
import { AdminMoviesController } from './admin-movies.controller';
import { AdminSessionsController } from './admin-sessions.controller';
import { OwnerGuard } from './owner.guard';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [AdminController, AdminAccountsController, AdminMoviesController, AdminSessionsController],
  providers: [AdminGuard, OwnerGuard],
})
export class AdminModule {}

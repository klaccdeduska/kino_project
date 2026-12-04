import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { AdminAccountsController } from './admin-accounts.controller';
import { AdminController } from './admin.controller';
import { AdminGuard } from './admin.guard';
import { OwnerGuard } from './owner.guard';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [AdminController, AdminAccountsController],
  providers: [AdminGuard, OwnerGuard],
})
export class AdminModule {}

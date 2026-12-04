import {
  BadRequestException, Body, Controller, ForbiddenException, Header,
  HttpCode, NotFoundException, Post, Put, UseGuards,
} from '@nestjs/common';
import type { RowDataPacket } from 'mysql2';
import { normalizeAccountEmail } from '../auth/account-email';
import { DatabaseService } from '../database/database.service';
import { OwnerGuard } from './owner.guard';

interface AccountRow extends RowDataPacket {
  email: string;
  role: 'user' | 'admin' | 'owner';
}

@Controller('api/admin/accounts')
@UseGuards(OwnerGuard)
export class AdminAccountsController {
  constructor(private readonly database: DatabaseService) {}

  @Post('lookup')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async lookup(@Body('email') value: unknown) {
    const email = normalizeAccountEmail(value);
    const [[account]] = await this.database.pool.execute<AccountRow[]>(
      'SELECT email, role FROM users WHERE email = ?', [email],
    );
    if (!account) throw new NotFoundException('Account not found');
    return account;
  }

  @Put('role')
  @Header('Cache-Control', 'no-store')
  async updateRole(@Body('email') value: unknown, @Body('role') role: unknown) {
    const email = normalizeAccountEmail(value);
    if (role !== 'admin' && role !== 'user') {
      throw new BadRequestException('Role must be admin or user');
    }

    const connection = await this.database.pool.getConnection();
    try {
      await connection.beginTransaction();
      const [[account]] = await connection.execute<AccountRow[]>(
        'SELECT email, role FROM users WHERE email = ? FOR UPDATE', [email],
      );
      if (!account) throw new NotFoundException('Account not found');
      if (account.role === 'owner') throw new ForbiddenException('Owner role cannot be changed');

      if (account.role !== role) {
        await connection.execute(`
          UPDATE users SET role = ?, session_version = session_version + 1,
            reset_token_hash = NULL, reset_token_expires = NULL
          WHERE email = ?
        `, [role, account.email]);
      }

      await connection.commit();
      return { email: account.email, role };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}

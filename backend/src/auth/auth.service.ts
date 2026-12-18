import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import type { Request, Response } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service';
import { createHash, randomBytes } from 'node:crypto';

interface UserRow extends RowDataPacket {
  id: number;
  email: string;
  password_hash: string;
  name: string | null;
  date_of_birth: string | null;
  language: string;
  recommendations_enabled: number;
  role: 'user' | 'admin' | 'owner';
  session_version: number;
}

function demoPasswordResetEnabled() {
  return process.env.NODE_ENV !== 'production' && process.env.DEMO_PASSWORD_RESET === 'true';
}

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly database: DatabaseService,
  ) { }

  async register(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail || !password) {
      throw new BadRequestException('Email and password are required');
    }

    const [users] = await this.database.pool.execute<UserRow[]>(
      'SELECT id FROM users WHERE email = ?',
      [normalizedEmail],
    );

    if (users.length > 0) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await hash(password, 10);

    try {
      await this.database.pool.execute(
        'INSERT INTO users (email, password_hash) VALUES (?, ?)',
        [normalizedEmail, passwordHash],
      );
    } catch (error: unknown) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'ER_DUP_ENTRY'
      ) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }

    return { message: 'Account created' };
  }

  async login(email: string, password: string, response: Response) {
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail || !password) {
      throw new BadRequestException('Email and password are required');
    }

    const [users] = await this.database.pool.execute<UserRow[]>(
      'SELECT id, email, password_hash, name, DATE_FORMAT(date_of_birth, "%Y-%m-%d") AS date_of_birth, language, recommendations_enabled, role, session_version FROM users WHERE email = ?',
      [normalizedEmail],
    );

    const user = users[0];
    if (!user || !(await compare(password, user.password_hash))) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const token = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      sessionVersion: user.session_version,
    });

    response.cookie('auth_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    return this.publicUser(user);
  }

  async me(request: Request) {
    const user = await this.getAuthenticatedUser(request);
    return this.publicUser(user);
  }

  async requireAdministrator(request: Request) {
    const user = await this.getAuthenticatedUser(request);
    if (user.role !== 'admin' && user.role !== 'owner') {
      throw new ForbiddenException('Administrator access required');
    }
  }

  async requireOwner(request: Request) {
    const user = await this.getAuthenticatedUser(request);
    if (user.role !== 'owner') {
      throw new ForbiddenException('Owner access required');
    }
  }

  async updateProfile(
    request: Request,
    body: {
      name?: string;
      dateOfBirth?: string;
      language?: string;
      recommendationsEnabled?: boolean;
    },
  ) {
    const current = await this.getAuthenticatedUser(request);

    const name = body.name?.trim() ?? current.name ?? null;
    const language = body.language?.trim() ?? current.language;
    if (
      body.recommendationsEnabled !== undefined &&
      typeof body.recommendationsEnabled !== 'boolean'
    ) {
      throw new BadRequestException(
        'Recommendations setting must be a boolean',
      );
    }

    const recommendationsEnabled =
      body.recommendationsEnabled === undefined
        ? null
        : Number(body.recommendationsEnabled);

    if (name !== null && name.length > 100) {
      throw new BadRequestException('Name is too long');
    }
    if (!['et', 'ru', 'en'].includes(language)) {
      throw new BadRequestException('Language must be et, ru or en');
    }

    let dateOfBirth: string | null;

    if (body.dateOfBirth === undefined) {
      dateOfBirth = current.date_of_birth;
    } else if (body.dateOfBirth === '') {
      dateOfBirth = null;
    } else {
      const value = body.dateOfBirth;

      if (
        typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
      ) {
        throw new BadRequestException('Invalid date of birth');
      }

      const birthDate = new Date(`${value}T00:00:00Z`);

      const today = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Tallinn',
      }).format(new Date());

      if (
        Number.isNaN(birthDate.getTime()) ||
        birthDate.toISOString().slice(0, 10) !== value ||
        value < '1000-01-01' ||
        value > today
      ) {
        throw new BadRequestException('Invalid date of birth');
      }

      dateOfBirth = value;
    }

    await this.database.pool.execute(
      `UPDATE users
       SET name = ?,
           date_of_birth = ?,
           language = ?,
           recommendations_enabled = COALESCE(?, recommendations_enabled)
       WHERE id = ?`,
      [
        name,
        dateOfBirth,
        language,
        recommendationsEnabled,
        current.id,
      ],
    );

    const [rows] = await this.database.pool.execute<UserRow[]>(
      'SELECT id, email, name, DATE_FORMAT(date_of_birth, "%Y-%m-%d") AS date_of_birth, language, recommendations_enabled, role FROM users WHERE id = ?',
      [current.id],
    );

    return this.publicUser(rows[0]);
  }

  async forgotPassword(email: string) {
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      throw new BadRequestException('Email is required');
    }

    const message = 'If the email exists, a reset link was sent';
    if (!demoPasswordResetEnabled()) return { message };

    const [users] = await this.database.pool.execute<UserRow[]>(
      "SELECT id FROM users WHERE email = ? AND role = 'user'",
      [normalizedEmail],
    );

    const user = users[0];
    if (!user) {
      return { message };
    }

    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expires = new Date(Date.now() + 60 * 60 * 1000);

    const [result] = await this.database.pool.execute<ResultSetHeader>(
      "UPDATE users SET reset_token_hash = ?, reset_token_expires = ? WHERE id = ? AND role = 'user'",
      [tokenHash, expires, user.id],
    );

    return {
      message,
      ...(result.affectedRows === 1 ? { resetToken: token } : {}),
    };
  }

  async resetPassword(token: string, password: string) {
    if (!demoPasswordResetEnabled()) {
      throw new BadRequestException('Password reset is unavailable');
    }

    if (!token) {
      throw new BadRequestException('Reset token is required');
    }

    if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      throw new BadRequestException(
        'Password must have at least 8 characters and at most 72 UTF-8 bytes',
      );
    }

    const tokenHash = createHash('sha256').update(token).digest('hex');
    const [users] = await this.database.pool.execute<UserRow[]>(
      `SELECT id FROM users
       WHERE reset_token_hash = ? AND reset_token_expires > NOW() AND role = 'user'`,
      [tokenHash],
    );

    const user = users[0];
    if (!user) {
      throw new BadRequestException('Reset token is invalid or expired');
    }

    const passwordHash = await hash(password, 10);
    const [result] = await this.database.pool.execute<ResultSetHeader>(
      `UPDATE users
       SET password_hash = ?, reset_token_hash = NULL, reset_token_expires = NULL
       WHERE id = ? AND role = 'user' AND reset_token_hash = ? AND reset_token_expires > NOW()`,
      [passwordHash, user.id, tokenHash],
    );
    if (result.affectedRows !== 1) {
      throw new BadRequestException('Reset token is invalid or expired');
    }

    return { message: 'Password has been reset' };
  }

  private async getAuthenticatedUser(request: Request) {
    const token: unknown = request.cookies?.auth_token;
    if (typeof token !== 'string' || !token) {
      throw new UnauthorizedException('Authentication required');
    }

    let payload: { sub?: number; sessionVersion?: number };
    try {
      payload = await this.jwtService.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired session');
    }

    if (!payload.sub)
      throw new UnauthorizedException('Authentication required');

    const [rows] = await this.database.pool.execute<UserRow[]>(
      'SELECT id, email, name, DATE_FORMAT(date_of_birth, "%Y-%m-%d") AS date_of_birth, language, recommendations_enabled, role, session_version FROM users WHERE id = ?',
      [payload.sub],
    );

    const user = rows[0];
    if (!user) throw new UnauthorizedException('User not found');
    // Tokens issued before the migration belong to version zero.
    if ((payload.sessionVersion ?? 0) !== user.session_version) {
      throw new UnauthorizedException('Session ended. Sign in again.');
    }
    return user;
  }

  private publicUser(user: UserRow) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      dateOfBirth: user.date_of_birth,
      language: user.language,
      recommendationsEnabled: Boolean(user.recommendations_enabled),
      role: user.role,
    };
  }
}

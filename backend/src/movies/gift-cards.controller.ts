import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Post,
  Req,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AuthService } from '../auth/auth.service';
import { DatabaseService } from '../database/database.service';

const hash = (code: string) => createHash('sha256').update(code).digest('hex');
// The same predicate controls the wallet action and the atomic refund.
const refundable = `buyer_id = owner_id AND balance_cents = value_cents
  AND transfer_hash IS NULL AND refund_blocked = FALSE AND refunded_at IS NULL`;

@Controller('api/gift-cards')
export class GiftCardsController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: DatabaseService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() request: Request) {
    const user = await this.auth.me(request);
    const [cards] = await this.db.pool.execute<RowDataPacket[]>(
      `SELECT id, value_cents AS valueCents, balance_cents AS balanceCents,
        UNIX_TIMESTAMP(expires_at) * 1000 AS expiresAt,
        (${refundable}) AS refundable,
        expires_at <= NOW() AS expired, transfer_hash IS NOT NULL AS pending,
        buyer_id = owner_id AND balance_cents = value_cents AS transferable
       FROM gift_cards WHERE owner_id = ? AND refunded_at IS NULL ORDER BY id DESC`,
      [user.id],
    );
    return cards;
  }

  // Like ticket checkout, this is a demo sale with no external payment gateway.
  @Post()
  async purchase(
    @Req() request: Request,
    @Body('purchaseId') purchaseId: unknown,
    @Body('amounts') amounts: unknown,
  ) {
    const user = await this.auth.me(request);
    if (
      typeof purchaseId !== 'string' ||
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(purchaseId) ||
      !Array.isArray(amounts) ||
      !amounts.length ||
      amounts.length > 10 ||
      !amounts.every(
        (amount: unknown): amount is number =>
          amount === 10 || amount === 20 || amount === 50,
      )
    ) {
      throw new BadRequestException('Invalid gift card order');
    }
    // One atomic insert. Every purchase starts at item 0, so a retry cannot issue more cards.
    try {
      await this.db.pool.execute(
        `INSERT INTO gift_cards (buyer_id, owner_id, purchase_id, item_no, value_cents, balance_cents, expires_at)
         VALUES ${amounts.map(() => '(?,?,?,?,?,?,DATE_ADD(NOW(), INTERVAL 6 MONTH))').join(',')}`,
        amounts.flatMap((amount, i) => [
          user.id,
          user.id,
          purchaseId,
          i,
          amount * 100,
          amount * 100,
        ]),
      );
    } catch (error) {
      if ((error as { code?: string }).code !== 'ER_DUP_ENTRY') throw error;
      const [existing] = await this.db.pool.execute<RowDataPacket[]>(
        'SELECT value_cents FROM gift_cards WHERE buyer_id = ? AND purchase_id = ? ORDER BY item_no',
        [user.id, purchaseId],
      );
      if (
        existing.length !== amounts.length ||
        existing.some((row, i) => row.value_cents !== amounts[i] * 100)
      )
        throw new ConflictException('Different gift card order');
    }
    return { purchaseId };
  }

  @Post(':id/refund')
  async refund(@Req() request: Request, @Param('id', ParseIntPipe) id: number) {
    const user = await this.auth.me(request);
    // Demo checkout: retain the original value as the full refund amount.
    const [result] = await this.db.pool.execute<ResultSetHeader>(
      `UPDATE gift_cards SET refunded_at = NOW(), balance_cents = 0
       WHERE id = ? AND buyer_id = ? AND ${refundable}`,
      [id, user.id],
    );
    if (!result.affectedRows) throw new ConflictException('Card not refundable');
    return { refunded: true };
  }

  @Post(':id/share')
  @Header('Cache-Control', 'no-store')
  async share(@Req() request: Request, @Param('id', ParseIntPipe) id: number) {
    const user = await this.auth.me(request);
    const code = randomBytes(16).toString('hex').toUpperCase();
    const [result] = await this.db.pool.execute<ResultSetHeader>(
      `UPDATE gift_cards SET transfer_hash = ?
       WHERE id = ? AND owner_id = ? AND refunded_at IS NULL
       AND buyer_id = owner_id AND balance_cents = value_cents AND expires_at > NOW()
       AND transfer_hash IS NULL`,
      [hash(code), id, user.id],
    );
    if (!result.affectedRows) throw new ConflictException('Card unavailable');
    return { code: code.match(/.{4}/g)?.join('-') };
  }

  @Post(':id/revoke')
  async revoke(@Req() request: Request, @Param('id', ParseIntPipe) id: number) {
    const user = await this.auth.me(request);
    const [result] = await this.db.pool.execute<ResultSetHeader>(
      'UPDATE gift_cards SET transfer_hash = NULL WHERE id = ? AND owner_id = ? AND transfer_hash IS NOT NULL',
      [id, user.id],
    );
    if (!result.affectedRows) throw new ConflictException('Card unavailable');
    return { revoked: true };
  }

  @Post('claim')
  async claim(@Req() request: Request, @Body('code') input: unknown) {
    const user = await this.auth.me(request);
    const code =
      typeof input === 'string'
        ? input.replace(/[\s-]/g, '').toUpperCase()
        : '';
    if (!/^[0-9A-F]{32}$/.test(code))
      throw new BadRequestException('Invalid gift code');
    const digest = hash(code);
    const [[card]] = await this.db.pool.execute<RowDataPacket[]>(
      'SELECT id FROM gift_cards WHERE transfer_hash = ?',
      [digest],
    );
    if (!card) throw new ConflictException('Invalid gift code');
    const [result] = await this.db.pool.execute<ResultSetHeader>(
      `UPDATE gift_cards SET owner_id = ?, transfer_hash = NULL, refund_blocked = TRUE
       WHERE id = ? AND transfer_hash = ? AND owner_id <> ? AND expires_at > NOW()`,
      [user.id, card.id, digest, user.id],
    );
    if (!result.affectedRows) throw new ConflictException('Invalid gift code');
    return { id: Number(card.id) };
  }
}

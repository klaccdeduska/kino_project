import { BadRequestException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

import { defaultPricing, type TicketPricing } from './ticket-pricing';

const checkoutDurationMs = 15 * 60 * 1000;

function sign(
  movieId: number,
  sessionId: number,
  expiresAt: number,
  quote = '',
) {
  const secret = process.env.JWT_SECRET;
  if (!secret)
    throw new Error('JWT_SECRET is required to sign checkout windows');

  return createHmac('sha256', secret)
    .update(`cinema-checkout:v1:${movieId}:${sessionId}:${expiresAt}${quote}`)
    .digest();
}

export function issueCheckoutWindow(
  movieId: number,
  sessionId: number,
  timeUntilShowtimeMs: number,
  pricing: TicketPricing,
) {
  const serverNow = Date.now();
  const expiresAt =
    serverNow + Math.min(checkoutDurationMs, timeUntilShowtimeMs);
  const quote = '.' + fields.map((key) => pricing[key]).join('.');
  const signature = sign(movieId, sessionId, expiresAt, quote).toString('hex');
  return {
    serverNow,
    expiresAt,
    pricing,
    token: `${expiresAt}.${signature}${quote}`,
  };
}

export function verifyCheckoutWindow(
  movieId: number,
  sessionId: number,
  token: unknown,
) {
  if (
    typeof token !== 'string' ||
    !/^\d{13}\.[a-f0-9]{64}(?:(?:\.\d{1,6}){5}){0,2}$/.test(token)
  ) {
    throw new BadRequestException('Invalid checkout window');
  }
  const expiresAt = Number(token.slice(0, 13));
  const signature = Buffer.from(token.slice(14, 78), 'hex');
  const quote = token.slice(78);
  if (!timingSafeEqual(signature, sign(movieId, sessionId, expiresAt, quote))) {
    throw new BadRequestException('Invalid checkout window');
  }
  if (!quote) return { expiresAt, pricing: defaultPricing, legacy: true };
  const values = quote.slice(1).split('.').map(Number);
  const pricing = { ...defaultPricing };
  values.forEach((value, i) => {
    pricing[fields[i]] = value;
  });
  return { expiresAt, pricing, legacy: values.length < fields.length };
}

// Keep the first five positions stable for checkout windows issued before the update.
const fields = [
  'standard',
  'vip',
  'child',
  'student',
  'senior',
  'superVip',
  'pregnancy',
  'parent',
  'disability',
  'companion',
] as const;

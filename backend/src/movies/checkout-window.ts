import { BadRequestException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

const checkoutDurationMs = 15 * 60 * 1000;

function sign(movieId: number, sessionId: number, expiresAt: number) {
  const secret = process.env.JWT_SECRET;
  if (!secret)
    throw new Error('JWT_SECRET is required to sign checkout windows');

  return createHmac('sha256', secret)
    .update(`cinema-checkout:v1:${movieId}:${sessionId}:${expiresAt}`)
    .digest();
}

export function issueCheckoutWindow(
  movieId: number,
  sessionId: number,
  timeUntilShowtimeMs: number,
) {
  const serverNow = Date.now();
  const expiresAt =
    serverNow + Math.min(checkoutDurationMs, timeUntilShowtimeMs);
  const signature = sign(movieId, sessionId, expiresAt).toString('hex');
  return { serverNow, expiresAt, token: `${expiresAt}.${signature}` };
}

export function verifyCheckoutWindow(
  movieId: number,
  sessionId: number,
  token: unknown,
) {
  if (typeof token !== 'string' || !/^\d{13}\.[a-f0-9]{64}$/.test(token)) {
    throw new BadRequestException('Invalid checkout window');
  }
  const expiresAt = Number(token.slice(0, 13));
  const signature = Buffer.from(token.slice(14), 'hex');
  if (!timingSafeEqual(signature, sign(movieId, sessionId, expiresAt))) {
    throw new BadRequestException('Invalid checkout window');
  }
  return expiresAt;
}

import { BadRequestException } from '@nestjs/common';

export function normalizeAccountEmail(email: unknown): string {
  if (typeof email !== 'string') throw new BadRequestException('A valid email is required');
  const normalized = email.trim().toLowerCase();
  if (normalized.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new BadRequestException('A valid email is required');
  }
  return normalized;
}

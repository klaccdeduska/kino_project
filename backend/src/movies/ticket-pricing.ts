import { BadRequestException } from '@nestjs/common';
import type { Pool, RowDataPacket } from 'mysql2/promise';

export const defaultPricing = {
  standard: 800,
  vip: 1200,
  child: 200,
  student: 100,
  senior: 200,
  superVip: 1600,
  pregnancy: 200,
  parent: 100,
  disability: 300,
  companion: 300,
};
export const discounts = [
  'child',
  'student',
  'senior',
  'pregnancy',
  'parent',
  'disability',
  'companion',
] as const;
export type TicketCategory = 'adult' | (typeof discounts)[number];
export type SeatType =
  'standard' | 'double' | 'vip' | 'accessible' | 'superVip';
export type TicketPricing = typeof defaultPricing;
const fields = Object.keys(defaultPricing) as (keyof TicketPricing)[];

export function validatePricing(
  body: Partial<TicketPricing> | null,
): TicketPricing {
  const values = fields.map((field) => body?.[field]);
  if (
    values.some(
      (value) =>
        typeof value !== 'number' ||
        !Number.isInteger(value) ||
        value < 0 ||
        value > 100000,
    )
  ) {
    throw new BadRequestException('Enter amounts between ?0 and ?1,000');
  }
  const pricing = Object.fromEntries(
    fields.map((field) => [field, body![field]]),
  ) as TicketPricing;
  if (
    Math.max(...discounts.map((field) => pricing[field])) >
    Math.min(pricing.standard, pricing.vip, pricing.superVip)
  ) {
    throw new BadRequestException('A discount cannot exceed either base price');
  }
  return pricing;
}

export async function readPricing(pool: Pool): Promise<TicketPricing> {
  const [[row]] = await pool.query<(RowDataPacket & TicketPricing)[]>(
    'SELECT standard, vip, child, student, senior, super_vip AS superVip, pregnancy, parent, disability, companion FROM ticket_pricing WHERE id = 1',
  );
  return row ?? defaultPricing;
}

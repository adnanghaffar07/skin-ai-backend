import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { deliveryCents, deliveryLabel, shippingBatch } from './delivery.js';
import { CreateOrderDto } from './dto/order.dto.js';

describe('delivery fees (December 2026 plan)', () => {
  it('Standard: $5 for the first item, $3 for the second, free from the third', () => {
    expect([1, 2, 3, 6].map((count) => deliveryCents('standard', count))).toEqual([500, 800, 800, 800]);
  });
  it('Fast: $40 for the whole order, however many items', () => {
    expect([1, 2, 5].map((count) => deliveryCents('express', count))).toEqual([4000, 4000, 4000]);
  });
  it('labels show the delivery time', () => {
    expect(deliveryLabel('standard')).toBe('Standard delivery (8-12 weeks)');
    expect(deliveryLabel('express')).toBe('Fast delivery (1-2 weeks)');
  });
  it('new orders cannot choose next-day delivery any more', () => {
    const order = plainToInstance(CreateOrderDto, { shipping_option: 'next_day' });
    const errors = validateSync(order).filter((error) => error.property === 'shipping_option');
    expect(errors).toHaveLength(1);
  });
});

describe('weekly shipping batch', () => {
  it('groups paid Standard orders by days 1-7, 8-14, 15-21 and 22 to the end of the month', () => {
    const at = (iso: string) => shippingBatch('standard', new Date(iso));
    expect(at('2026-12-01T10:00:00Z')).toBe('Dec 1-7, 2026');
    expect(at('2026-12-14T23:59:00Z')).toBe('Dec 8-14, 2026');
    expect(at('2026-12-15T00:00:00Z')).toBe('Dec 15-21, 2026');
    expect(at('2026-12-31T12:00:00Z')).toBe('Dec 22-31, 2026');
    expect(at('2027-02-25T12:00:00Z')).toBe('Feb 22-28, 2027');
  });
  it('fast orders ship now and unpaid orders have no batch', () => {
    expect(shippingBatch('express', new Date('2026-12-03T00:00:00Z'))).toBe('Ship now (fast delivery)');
    expect(shippingBatch('standard', null)).toBeNull();
  });
});

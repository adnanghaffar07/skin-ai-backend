import { describe, expect, it } from 'vitest';
import { countryName, deliveryCents, deliveryLabel, regionOf, shippingBatch } from './delivery.js';

describe('delivery inside the USA and Canada (market rates)', () => {
  it('Standard is $5.99, free from $50 of items', () => {
    expect([1000, 4999, 5000, 12000].map((subtotal) => deliveryCents('standard', subtotal))).toEqual([599, 599, 0, 0]);
  });
  it('Express is $12.95 and Next day $24.95, whatever the order', () => {
    expect([1000, 20000].map((subtotal) => deliveryCents('express', subtotal))).toEqual([1295, 1295]);
    expect([1000, 20000].map((subtotal) => deliveryCents('next_day', subtotal))).toEqual([2495, 2495]);
  });
  it('the USA and Canada are domestic; orders without a country (older ones) count as USA', () => {
    expect(['US', 'ca', null, undefined].map(regionOf)).toEqual(['domestic', 'domestic', 'domestic', 'domestic']);
  });
  it('labels show the delivery times', () => {
    expect(deliveryLabel('standard')).toBe('Standard delivery (3-7 business days)');
    expect(deliveryLabel('express')).toBe('Express delivery (2-3 business days)');
  });
});

describe('international delivery (outside the USA and Canada)', () => {
  it('Standard is $9.99, free from $75 of items', () => {
    expect([2000, 7499, 7500].map((subtotal) => deliveryCents('intl_standard', subtotal))).toEqual([999, 999, 0]);
  });
  it('Fast is $45, whatever the order', () => {
    expect([2000, 30000].map((subtotal) => deliveryCents('intl_fast', subtotal))).toEqual([4500, 4500]);
  });
  it('every other country is international', () => {
    expect(['PK', 'GB', 'MX', 'AE'].map(regionOf)).toEqual(['international', 'international', 'international', 'international']);
  });
  it('labels show the international delivery times', () => {
    expect(deliveryLabel('intl_standard')).toBe('International standard delivery (8-12 weeks)');
    expect(deliveryLabel('intl_fast')).toBe('International fast delivery (1-2 weeks)');
  });
  it('country names for emails', () => {
    expect(countryName('PK')).toBe('Pakistan');
    expect(countryName(null)).toBe('United States');
  });
});

describe('weekly shipping batch (international standard only)', () => {
  it('groups paid international standard orders by days 1-7, 8-14, 15-21 and 22 to the end of the month', () => {
    const at = (iso: string) => shippingBatch('intl_standard', new Date(iso));
    expect(at('2026-12-01T10:00:00Z')).toBe('Dec 1-7, 2026');
    expect(at('2026-12-14T23:59:00Z')).toBe('Dec 8-14, 2026');
    expect(at('2026-12-15T00:00:00Z')).toBe('Dec 15-21, 2026');
    expect(at('2026-12-31T12:00:00Z')).toBe('Dec 22-31, 2026');
    expect(at('2027-02-25T12:00:00Z')).toBe('Feb 22-28, 2027');
  });
  it('USA/Canada and international fast orders ship now; unpaid orders have no batch', () => {
    const paid = new Date('2026-12-03T00:00:00Z');
    expect(shippingBatch('standard', paid)).toBe('Ship now (USA/Canada)');
    expect(shippingBatch('intl_fast', paid)).toBe('Ship now (international fast)');
    expect(shippingBatch('intl_standard', null)).toBeNull();
  });
});

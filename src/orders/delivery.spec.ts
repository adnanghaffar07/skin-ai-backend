import { describe, expect, it } from 'vitest';
import { countryName, deliveryCents, deliveryLabel, regionOf, shippingBatch } from './delivery.js';

describe('delivery inside the USA and Canada', () => {
  it('Standard is free, Express $6 and Next day $10, however many items', () => {
    expect([1, 3, 8].map((count) => deliveryCents('standard', count))).toEqual([0, 0, 0]);
    expect([1, 3].map((count) => deliveryCents('express', count))).toEqual([600, 600]);
    expect([1, 3].map((count) => deliveryCents('next_day', count))).toEqual([1000, 1000]);
  });
  it('the USA and Canada are domestic; orders without a country (older ones) count as USA', () => {
    expect(['US', 'ca', null, undefined].map(regionOf)).toEqual(['domestic', 'domestic', 'domestic', 'domestic']);
  });
  it('labels show the US delivery times', () => {
    expect(deliveryLabel('standard')).toBe('Standard delivery (3-5 business days)');
    expect(deliveryLabel('express')).toBe('Express delivery (1-2 business days)');
  });
});

describe('international delivery (outside the USA and Canada)', () => {
  it('Standard: $5 for the first item, $3 for the second, free from the third', () => {
    expect([1, 2, 3, 6].map((count) => deliveryCents('intl_standard', count))).toEqual([500, 800, 800, 800]);
  });
  it('Fast: $40 for the whole order', () => {
    expect([1, 2, 5].map((count) => deliveryCents('intl_fast', count))).toEqual([4000, 4000, 4000]);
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

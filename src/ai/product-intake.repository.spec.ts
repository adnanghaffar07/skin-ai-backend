import { describe, expect, it } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import type { AiProduct } from './ai.types.js';
import { ProductIntakeRepository } from './product-intake.repository.js';

const product: AiProduct = {
  external_id: 'ext-1',
  retailer: { name: 'Store', domain: 'store.example' },
  url: 'https://store.example/p',
  name: 'Cream',
  brand: 'Brand',
  category: 'moisturizer' as AiProduct['category'],
  price: { amount: '24.50', currency: 'USD' },
  compare_at_price: null,
  in_stock: true,
  checked_at: '2026-12-15T00:00:00Z',
  image_url: null,
  ingredients: null,
  description: null,
  how_to_use: null,
  cautions: null,
  concern_codes: [],
  reason: null,
  reason_codes: [],
  routine: null,
  person_cautions: [],
  ingredient_flags: [],
  ingredient_flags_basis: null,
  wellness_tip: null,
};

/** A database that answers the lookups saveOne makes; `checked` is the recently checked offer, if any. */
function fakeDatabase(checked: { store_amount: string; store_compare_at_amount: string | null; checked_at: string } | null) {
  const calls: { sql: string; params: unknown[] }[] = [];
  const db = {
    query: async (sql: string, params: unknown[] = []) => {
      calls.push({ sql, params });
      if (sql.includes('from public.brands')) return [{ id: 'brand-1' }];
      if (sql.includes('insert into public.products')) return [{ id: 'product-1' }];
      if (sql.includes('insert into public.product_variants')) return [{ id: 'variant-1' }];
      if (sql.includes('checked_at > now()')) return checked ? [checked] : [];
      if (sql.includes('from public.product_prices')) return [];
      return [];
    },
  };
  const database = { transaction: (work: (q: typeof db) => Promise<unknown>) => work(db) } as unknown as DatabaseService;
  return { database, calls };
}

describe('ProductIntakeRepository.save', () => {
  it('keeps the store price checked in the last 36 hours over the search price', async () => {
    const { database, calls } = fakeDatabase({ store_amount: '35.00', store_compare_at_amount: null, checked_at: '2026-12-15T03:00:00Z' });
    const [saved] = await new ProductIntakeRepository(database).save([product], 'US', 850, 'ai');

    expect(saved!.amount).toBe('37.98');
    const price = calls.find((call) => call.sql.startsWith('insert into public.product_prices'))!;
    expect(price.params[3]).toBe('37.98');
    const offer = calls.find((call) => call.sql.includes('insert into public.product_offers'))!;
    expect(offer.params[7]).toBe('35.00');
    expect(offer.params[11]).toBe('2026-12-15T03:00:00Z');
  });

  it('uses the search price when the offer was not checked recently', async () => {
    const { database, calls } = fakeDatabase(null);
    const [saved] = await new ProductIntakeRepository(database).save([product], 'US', 850, 'ai');

    expect(saved!.amount).toBe('26.58');
    const offer = calls.find((call) => call.sql.includes('insert into public.product_offers'))!;
    expect(offer.params[7]).toBe('24.50');
    expect(offer.params[11]).toBe(product.checked_at);
  });
});

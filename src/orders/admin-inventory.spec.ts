import { describe, expect, it, vi } from 'vitest';
import { AdminInventoryController } from './admin-inventory.controller.js';
import type { DatabaseService } from '../database/database.service.js';
import { OrdersRepository, type OutOfStockRow } from './orders.repository.js';

const row = (over: Partial<OutOfStockRow> = {}): OutOfStockRow => ({
  id: 'p1',
  name: '10% Niacinamide Serum',
  brand: 'Inkey List',
  image_url: null,
  retailer_name: 'Theinkeylist',
  retailer_url: 'https://theinkeylist.com/p',
  checked_at: new Date('2026-11-26T03:13:00Z'),
  wishlisted: 2,
  ...over,
});

describe('admin inventory (CEO: out-of-stock products, for the team)', () => {
  it('lists out-of-stock products with the store, last check and wishlist count', async () => {
    const repo = { adminOutOfStock: vi.fn().mockResolvedValue([row(), row({ id: 'p2', checked_at: null, wishlisted: '0' as unknown as number })]) };
    const result = await new AdminInventoryController(repo as unknown as OrdersRepository).outOfStock();
    expect(repo.adminOutOfStock).toHaveBeenCalledWith('US');
    expect(result.items[0]).toMatchObject({ id: 'p1', retailer_name: 'Theinkeylist', checked_at: '2026-11-26T03:13:00.000Z', wishlisted: 2 });
    expect(result.items[1]).toMatchObject({ id: 'p2', checked_at: null, wishlisted: 0 });
  });

  it('asks the database only for products with no store offer in stock, most-wished first', async () => {
    const query = vi.fn().mockResolvedValue([]);
    await new OrdersRepository({ query } as unknown as DatabaseService).adminOutOfStock('US');
    const [sql, params] = query.mock.calls[0];
    expect(params).toEqual(['US']);
    expect(sql).toMatch(/not exists \(select 1 from public\.product_offers o where o\.product_id = p\.id and o\.market_code = \$1 and o\.in_stock\)/);
    expect(sql).toMatch(/order by wishlisted desc/);
  });
});

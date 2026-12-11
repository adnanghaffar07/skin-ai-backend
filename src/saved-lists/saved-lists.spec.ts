import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import type { UsersService } from '../users/users.service.js';
import { cartContents, SavedListsService, tidy } from './saved-lists.js';

const user = { id: 'u1', email: null, displayName: null };
const a = '11111111-1111-4111-8111-111111111111';
const b = '22222222-2222-4222-8222-222222222222';

describe('saved lists', () => {
  it('keeps each product once', () => {
    expect(tidy({ wishlist: [a, b, a], cart: [{ product_id: a, quantity: 2 }, { product_id: a, quantity: 5 }] })).toEqual({
      wishlist: [a, b],
      cart: [{ product_id: a, quantity: 2 }],
    });
  });
  it('is empty for a new account, and saves both lists for the caller only', async () => {
    const database = { query: vi.fn(async (sql: string, _params?: unknown[]) => (sql.startsWith('insert') ? [{ updated_at: new Date('2026-11-24T00:00:00Z') }] : [])) };
    const service = new SavedListsService({ getMe: vi.fn() } as unknown as UsersService, database as unknown as DatabaseService);
    expect(await service.get(user)).toEqual({ wishlist: [], cart: [], updated_at: null });
    await service.save(user, { wishlist: [a], cart: [{ product_id: b, quantity: 1 }] });
    expect(database.query.mock.calls[1][1]).toEqual(['u1', JSON.stringify([a]), JSON.stringify([{ product_id: b, quantity: 1 }]), JSON.stringify({ [b]: 1 })]);
  });
  it('compares carts by products and quantities, not by order', () => {
    expect(cartContents([{ product_id: a, quantity: 2 }, { product_id: b, quantity: 1 }])).toEqual(cartContents([{ product_id: b, quantity: 1 }, { product_id: a, quantity: 2 }]));
    expect(cartContents([{ product_id: a, quantity: 2 }])).not.toEqual(cartContents([{ product_id: a, quantity: 3 }]));
    expect(cartContents([])).toEqual({});
  });
  it('restarts the cart reminders only when the cart contents change, and stops them when it empties', async () => {
    const database = { query: vi.fn(async (_sql: string, _params?: unknown[]) => [{ updated_at: new Date() }]) };
    const service = new SavedListsService({ getMe: vi.fn() } as unknown as UsersService, database as unknown as DatabaseService);
    await service.save(user, { wishlist: [a], cart: [{ product_id: b, quantity: 1 }] });
    const sql = database.query.mock.calls[0][0];
    // A new row starts the clock only for a non-empty cart.
    expect(sql).toContain('case when jsonb_array_length($3::jsonb) > 0 then now() end, 0');
    // An existing row: empty cart clears it, the same contents keep clock and stage, different contents restart both.
    expect(sql).toMatch(/cart_changed_at = case\s+when jsonb_array_length\(excluded\.cart\) = 0 then null\s+when .* = \$4::jsonb then l\.cart_changed_at\s+else now\(\) end/s);
    expect(sql).toMatch(/cart_reminder_stage = case\s+when jsonb_array_length\(excluded\.cart\) > 0 and .* = \$4::jsonb then l\.cart_reminder_stage\s+else 0 end/s);
    // The stored cart is turned into the same {product id: quantity} shape, so line order does not count as a change.
    expect(sql).toContain("jsonb_object_agg(e->>'product_id', (e->>'quantity')::int)");
  });
});

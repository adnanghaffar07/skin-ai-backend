import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import type { OrdersService } from '../orders/orders.service.js';
import type { FcmSender, PushMessage, PushResult } from './fcm-sender.js';
import {
  CartRow,
  cartMessage,
  dueCartStage,
  inWakingHours,
  localHour,
  MAX_PUSHES_PER_RUN,
  NotificationsJob,
  NotificationsRepository,
  StockRow,
  stockMessage,
} from './notifications-job.js';

const HOUR = 60 * 60 * 1000;
/** 12:00 UTC: 12:00 in London, 07:00 in New York, 17:00 in Karachi, 23:00 in Sydney (daylight time). */
const NOW = new Date('2026-12-11T12:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms);

const cart = (overrides: Partial<CartRow> = {}): CartRow => ({
  user_id: 'u1',
  stage: 0,
  cart_changed_at: ago(2 * HOUR),
  changed_key: 'key',
  items: 1,
  first_name: 'Hydrating Serum',
  devices: [{ token: 't1', time_zone: 'Europe/London' }],
  ...overrides,
});

function setup(options: { enabled?: boolean; carts?: CartRow[]; stock?: StockRow[]; stale?: string[]; result?: (token: string) => PushResult } = {}) {
  const sent: { token: string; message: PushMessage }[] = [];
  const sender = {
    enabled: options.enabled ?? true,
    send: vi.fn(async (token: string, message: PushMessage) => {
      sent.push({ token, message });
      return options.result?.(token) ?? 'sent';
    }),
  };
  const calls: string[] = [];
  const repo = {
    removeUnwishedWatches: vi.fn(async () => (calls.push('prune'), 1)),
    watchOutOfStock: vi.fn(async () => (calls.push('watch'), 2)),
    outOfStockWishlisted: vi.fn(async () => (calls.push('stale'), options.stale ?? [])),
    dueCarts: vi.fn(async () => (calls.push('carts'), options.carts ?? [])),
    advanceCart: vi.fn(async () => undefined),
    backInStock: vi.fn(async () => (calls.push('stock'), options.stock ?? [])),
    clearWatches: vi.fn(async () => undefined),
  };
  const orders = { checkStock: vi.fn(async (ids: string[]) => (calls.push('recheck'), { items: ids.map(id => ({ product_id: id })), checked: true })) };
  const job = new NotificationsJob(repo as unknown as NotificationsRepository, sender as unknown as FcmSender, orders as unknown as OrdersService);
  job.now = () => NOW;
  return { job, repo, sender, orders, sent, calls };
}

describe('quiet hours', () => {
  it('reads the hour on the phone, UTC when the zone is unknown or broken', () => {
    expect(localHour('America/New_York', NOW)).toBe(7);
    expect(localHour('Asia/Karachi', NOW)).toBe(17);
    expect(localHour(null, NOW)).toBe(12);
    expect(localHour('Not/AZone', NOW)).toBe(12);
    expect(localHour('UTC', new Date('2026-12-11T00:30:00Z'))).toBe(0);
  });

  it('allows 09:00 to 20:59', () => {
    expect(inWakingHours('UTC', new Date('2026-12-11T08:59:00Z'))).toBe(false);
    expect(inWakingHours('UTC', new Date('2026-12-11T09:00:00Z'))).toBe(true);
    expect(inWakingHours('UTC', new Date('2026-12-11T20:59:00Z'))).toBe(true);
    expect(inWakingHours('UTC', new Date('2026-12-11T21:00:00Z'))).toBe(false);
  });
});

describe('cart reminder timing and copy', () => {
  it('is due 1 h, 24 h and 72 h after the cart changed', () => {
    expect(dueCartStage(59 * 60 * 1000)).toBe(0);
    expect(dueCartStage(HOUR)).toBe(1);
    expect(dueCartStage(23 * HOUR)).toBe(1);
    expect(dueCartStage(24 * HOUR)).toBe(2);
    expect(dueCartStage(72 * HOUR)).toBe(3);
    expect(dueCartStage(500 * HOUR)).toBe(3);
  });

  it('has its own honest copy for each reminder', () => {
    expect(cartMessage(1, 'Hydrating Serum', 1)).toEqual({ title: 'Your picks are waiting', body: 'Hydrating Serum is still in your cart. Ready when you are.', data: { type: 'cart' } });
    expect(cartMessage(1, 'Hydrating Serum', 3).body).toBe('Hydrating Serum and 2 more are still in your cart. Ready when you are.');
    expect(cartMessage(2, 'x', 1)).toEqual({ title: 'Still thinking it over?', body: 'Your cart is saved. Checking out takes less than a minute.', data: { type: 'cart' } });
    expect(cartMessage(3, 'x', 1)).toEqual({ title: 'Your cart is still here', body: 'Store stock changes often, so complete your order while your picks are available.', data: { type: 'cart' } });
    for (const stage of [1, 2, 3]) {
      expect(cartMessage(stage, 'x', 2).body).not.toMatch(/%|off|discount|only \d|left|hurry/i);
    }
  });
});

describe('notifications job: cart reminders', () => {
  it('does nothing at all while push is not configured', async () => {
    const { job, repo, sender, orders } = setup({ enabled: false, carts: [cart()] });
    await expect(job.run()).resolves.toMatchObject({ enabled: false, pushes: 0 });
    expect(repo.dueCarts).not.toHaveBeenCalled();
    expect(repo.watchOutOfStock).not.toHaveBeenCalled();
    expect(orders.checkStock).not.toHaveBeenCalled();
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('sends the first reminder after an hour and records it', async () => {
    const { job, repo, sent } = setup({ carts: [cart({ items: 2 })] });
    await expect(job.run()).resolves.toMatchObject({ cart_reminders: 1, pushes: 1 });
    expect(sent[0].message.body).toBe('Hydrating Serum and 1 more are still in your cart. Ready when you are.');
    expect(repo.advanceCart).toHaveBeenCalledWith('u1', 1, 'key');
  });

  it('sends the second at 24 h and the third at 72 h', async () => {
    const { job, repo, sent } = setup({
      carts: [cart({ user_id: 'a', stage: 1, cart_changed_at: ago(25 * HOUR) }), cart({ user_id: 'b', stage: 2, cart_changed_at: ago(73 * HOUR), devices: [{ token: 't2', time_zone: null }] })],
    });
    await job.run();
    expect(sent.map(s => s.message.title)).toEqual(['Still thinking it over?', 'Your cart is still here']);
    expect(repo.advanceCart).toHaveBeenCalledWith('a', 2, 'key');
    expect(repo.advanceCart).toHaveBeenCalledWith('b', 3, 'key');
  });

  it('never sends a reminder that is not due yet or already sent', async () => {
    const { job, sender } = setup({ carts: [cart({ cart_changed_at: ago(30 * 60 * 1000) }), cart({ user_id: 'b', stage: 1, cart_changed_at: ago(5 * HOUR) })] });
    await job.run();
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('skips straight to the latest due reminder instead of sending a burst', async () => {
    const { job, repo, sent } = setup({ carts: [cart({ stage: 0, cart_changed_at: ago(80 * HOUR) })] });
    await job.run();
    expect(sent).toHaveLength(1);
    expect(sent[0].message.title).toBe('Your cart is still here');
    expect(repo.advanceCart).toHaveBeenCalledWith('u1', 3, 'key');
  });

  it('only sends to phones where it is daytime, and waits when none is', async () => {
    const devices = [
      { token: 'ny', time_zone: 'America/New_York' },
      { token: 'khi', time_zone: 'Asia/Karachi' },
      { token: 'syd', time_zone: 'Australia/Sydney' },
    ];
    const { job, repo, sent } = setup({ carts: [cart({ devices }), cart({ user_id: 'night', devices: [devices[0]] })] });
    const result = await job.run();
    expect(sent.map(s => s.token)).toEqual(['khi']);
    expect(result).toMatchObject({ cart_reminders: 1, quiet_hours: 1 });
    expect(repo.advanceCart).toHaveBeenCalledTimes(1);
    expect(repo.advanceCart).toHaveBeenCalledWith('u1', 1, 'key');
  });

  it('does not count a reminder no phone accepted, so it is tried again', async () => {
    const { job, repo } = setup({ carts: [cart()], result: () => 'failed' });
    await expect(job.run()).resolves.toMatchObject({ cart_reminders: 0, failed: 1 });
    expect(repo.advanceCart).not.toHaveBeenCalled();
  });

  it('counts dead tokens', async () => {
    const { job } = setup({ carts: [cart({ devices: [{ token: 'dead', time_zone: null }, { token: 'ok', time_zone: null }] })], result: token => (token === 'dead' ? 'invalid' : 'sent') });
    await expect(job.run()).resolves.toMatchObject({ cart_reminders: 1, invalid_tokens: 1, pushes: 2 });
  });

  it(`stops at ${MAX_PUSHES_PER_RUN} pushes in one run`, async () => {
    const carts = Array.from({ length: 300 }, (_, i) =>
      cart({ user_id: `u${i}`, devices: [{ token: `a${i}`, time_zone: null }, { token: `b${i}`, time_zone: null }] }),
    );
    const { job, sender, repo } = setup({ carts, stock: [{ user_id: 'x', products: [{ product_id: 'p', name: 'n', brand: 'b' }], devices: [{ token: 'x', time_zone: null }] }] });
    const result = await job.run();
    expect(sender.send).toHaveBeenCalledTimes(MAX_PUSHES_PER_RUN);
    expect(result).toMatchObject({ pushes: MAX_PUSHES_PER_RUN, capped: true, cart_reminders: 250 });
    // Nothing is left for back-in-stock, so it is not even looked up.
    expect(repo.backInStock).not.toHaveBeenCalled();
  });
});

describe('notifications job: back in stock', () => {
  const product = (id: string) => ({ product_id: id, name: `Serum ${id}`, brand: 'Clara Labs' });

  it('watches out-of-stock wishlist products, rechecks the store, then sends', async () => {
    const { job, orders, calls } = setup({ stale: ['p1', 'p2'] });
    await expect(job.run()).resolves.toMatchObject({ watches_removed: 1, watches_added: 2, stock_rechecked: 2 });
    expect(orders.checkStock).toHaveBeenCalledWith(['p1', 'p2'], 'US');
    expect(calls).toEqual(['prune', 'watch', 'stale', 'recheck', 'carts', 'stock']);
  });

  it('carries on when the store recheck fails', async () => {
    const { job, orders } = setup({ stale: ['p1'], stock: [{ user_id: 'u1', products: [product('p1')], devices: [{ token: 't', time_zone: null }] }] });
    orders.checkStock.mockRejectedValueOnce(new Error('AI down'));
    await expect(job.run()).resolves.toMatchObject({ stock_rechecked: 0, back_in_stock: 1 });
  });

  it('sends one push about one product, then stops watching it', async () => {
    const { job, repo, sent } = setup({ stock: [{ user_id: 'u1', products: [product('p1')], devices: [{ token: 't', time_zone: null }] }] });
    await expect(job.run()).resolves.toMatchObject({ back_in_stock: 1 });
    expect(sent[0].message).toEqual({ title: 'Back in stock', body: 'Clara Labs Serum p1 from your wishlist is available again.', data: { type: 'stock', product_id: 'p1' } });
    expect(repo.clearWatches).toHaveBeenCalledWith('u1', ['p1']);
  });

  it('combines several products into one push', async () => {
    const { job, repo, sent } = setup({ stock: [{ user_id: 'u1', products: [product('p1'), product('p2'), product('p3')], devices: [{ token: 't', time_zone: null }] }] });
    await job.run();
    expect(sent).toHaveLength(1);
    expect(sent[0].message).toEqual({ title: 'Back in stock', body: '3 wishlist products are back in stock.', data: { type: 'stock' } });
    expect(repo.clearWatches).toHaveBeenCalledWith('u1', ['p1', 'p2', 'p3']);
  });

  it('keeps watching when the push could not go out (night time or a failure)', async () => {
    const night = setup({ stock: [{ user_id: 'u1', products: [product('p1')], devices: [{ token: 't', time_zone: 'America/New_York' }] }] });
    await expect(night.job.run()).resolves.toMatchObject({ back_in_stock: 0, quiet_hours: 1 });
    expect(night.repo.clearWatches).not.toHaveBeenCalled();
    const failing = setup({ stock: [{ user_id: 'u1', products: [product('p1')], devices: [{ token: 't', time_zone: null }] }], result: () => 'failed' });
    await failing.job.run();
    expect(failing.repo.clearWatches).not.toHaveBeenCalled();
  });

  it('names the product even without a brand', () => {
    expect(stockMessage([{ product_id: 'p', name: 'Serum', brand: '' }]).body).toBe('Serum from your wishlist is available again.');
  });
});

describe('notifications repository', () => {
  function repo(rows: unknown[] = []) {
    const database = { query: vi.fn(async (_sql: string, _params?: unknown[]) => rows) };
    return { database, repo: new NotificationsRepository(database as unknown as DatabaseService) };
  }

  it('finds carts only for opted-in people with a phone and no order since the cart changed', async () => {
    const { database, repo: r } = repo();
    await r.dueCarts();
    const sql = database.query.mock.calls[0][0];
    expect(sql).toContain('jsonb_array_length(l.cart) > 0 and l.cart_changed_at is not null and l.cart_reminder_stage < 3');
    expect(sql).toContain('not exists (select 1 from public.orders o where o.user_id = l.user_id and o.created_at > l.cart_changed_at)');
    expect(sql).toContain("when 0 then interval '1 hour' when 1 then interval '24 hours' else interval '72 hours'");
    expect(sql).toContain('select pr.shopping_notifications from public.user_profiles pr where pr.user_id = l.user_id), true)');
    expect(sql).toContain('exists (select 1 from public.push_devices d where d.user_id = l.user_id)');
  });

  it('records a reminder only if the cart did not change meanwhile', async () => {
    const { database, repo: r } = repo();
    await r.advanceCart('u1', 2, '2026-12-10 09:00:00.123456+00');
    expect(database.query.mock.calls[0][0]).toContain('cart_reminder_stage < $2 and cart_changed_at = $3::timestamptz');
    expect(database.query.mock.calls[0][1]).toEqual(['u1', 2, '2026-12-10 09:00:00.123456+00']);
  });

  it('watches only out-of-stock products of opted-in people, in the US market', async () => {
    const { database, repo: r } = repo([1, 1]);
    await expect(r.watchOutOfStock()).resolves.toBe(2);
    const [sql, params] = database.query.mock.calls[0];
    expect(sql).toContain('o.market_code = $1) = false');
    expect(sql).toContain('on conflict do nothing');
    expect(params).toEqual(['US']);
  });

  it('sends back-in-stock only for watched products in stock again, grouped per person', async () => {
    const { database, repo: r } = repo();
    await r.backInStock(10);
    const [sql, params] = database.query.mock.calls[0];
    expect(sql).toContain('from public.wishlist_stock_watch w');
    expect(sql).toContain('group by w.user_id');
    expect(params).toEqual(['US', 10]);
  });

  it('forgets watches for products taken off the wishlist', async () => {
    const { database, repo: r } = repo([1]);
    await expect(r.removeUnwishedWatches()).resolves.toBe(1);
    expect(database.query.mock.calls[0][0]).toContain("l.wishlist ? w.product_id::text");
  });
});

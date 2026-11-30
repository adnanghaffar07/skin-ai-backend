import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import { OrdersRepository } from './orders.repository.js';

function build() {
  const query = vi.fn().mockResolvedValue([{ id: 'o1' }]);
  const database = { transaction: (fn: (db: { query: typeof query }) => Promise<unknown>) => fn({ query }) };
  const repo = new OrdersRepository(database as unknown as DatabaseService);
  const update = () => String(query.mock.calls[0]![0]).replace(/\s+/g, ' ');
  return { repo, query, update };
}

describe('OrdersRepository.changeStatus', () => {
  it('stamps the new step and keeps the tracking when moving forward', async () => {
    const { repo, update } = build();
    await repo.changeStatus('o1', 'paid', { to: 'shipped', carrier: 'USPS', trackingNumber: '9400' }, 'admin1');
    expect(update()).toContain('shipped_at = now()');
    expect(update()).toContain('carrier = coalesce($4, carrier)');
    expect(update()).not.toContain('carrier = null');
    expect(update()).not.toContain('tracking_number = null');
  });

  it('clears the later steps and the tracking when moving back to confirmed, setting each column once', async () => {
    const { repo, update } = build();
    await repo.changeStatus('o1', 'delivered', { to: 'paid' }, 'admin1');
    for (const column of ['carrier', 'tracking_number', 'ordered_from_store_at', 'shipped_at', 'delivered_at']) {
      expect(update()).toContain(`${column} = null`);
      expect(update().split(`${column} =`).length - 1).toBe(1);
    }
  });

  it('clears only the delivered date when moving back to shipped', async () => {
    const { repo, update } = build();
    await repo.changeStatus('o1', 'delivered', { to: 'shipped' }, 'admin1');
    expect(update()).toContain('delivered_at = null');
    expect(update()).toContain('tracking_number = coalesce($5, tracking_number)');
    expect(update()).toContain('shipped_at = now()');
  });

  it('records who moved it, from where to where', async () => {
    const { repo, query } = build();
    await repo.changeStatus('o1', 'shipped', { to: 'paid', note: 'Marked shipped by mistake' }, 'admin1');
    expect(query.mock.calls[1]![1]).toEqual(['o1', 'shipped', 'paid', 'admin1', 'Marked shipped by mistake']);
  });
});

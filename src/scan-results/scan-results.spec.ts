import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import type { UsersService } from '../users/users.service.js';
import { checkClientId, CLEAR_FINDINGS, CLEAR_ITEM_TEXT, planTag, ScanResultsService } from './scan-results.js';

const user = { id: 'u1', email: null, displayName: null };
const metrics = [{ id: 'redness', level: 'mild', score: 30, note: 'Mild, on cheeks' }];

function setup() {
  const database = {
    query: vi.fn(async (sql: string, params: unknown[]): Promise<unknown[]> =>
      sql.startsWith('insert')
        ? [{ client_id: params[1], analysed_at: new Date(params[2] as string), source: params[3], metrics: JSON.parse(params[4] as string), issues: JSON.parse(params[5] as string) }]
        : [],
    ),
    transaction: vi.fn(async (work: (db: unknown) => Promise<unknown>) => work(database)),
  };
  const users = { getMe: vi.fn().mockResolvedValue({}) };
  return { database, service: new ScanResultsService(users as unknown as UsersService, database as unknown as DatabaseService) };
}

describe('scan results', () => {
  it('saves a scan by the phone\'s id and returns it', async () => {
    const { service, database } = setup();
    const saved = await service.save(user, 'scan-1795461200000', { analysed_at: '2026-11-24T09:30:00.000Z', metrics });
    expect(saved).toEqual({ client_id: 'scan-1795461200000', analysed_at: '2026-11-24T09:30:00.000Z', source: 'device', metrics, issues: [] });
    expect(database.query.mock.calls[0][1][0]).toBe('u1');
  });
  it('only lists and deletes the caller\'s own scans', async () => {
    const { service, database } = setup();
    await service.list(user);
    await service.remove(user, 'scan-1');
    for (const call of database.query.mock.calls) {
      expect(call[0]).toContain('user_id = $1');
      expect(call[1][0]).toBe('u1');
    }
  });
  it('clears what the AI found in the deleted scan from its plans', async () => {
    const { service, database } = setup();
    const at = new Date('2026-12-24T21:51:16.219Z');
    database.query.mockImplementation(async (sql: string) =>
      sql.startsWith('delete') ? [{ analysed_at: at }] : sql === CLEAR_FINDINGS ? [{ id: 'set-1' }] : [],
    );
    await service.remove(user, 'scan-1798149076219');
    expect(database.transaction).toHaveBeenCalledOnce();
    expect(database.query).toHaveBeenCalledWith(CLEAR_FINDINGS, ['u1', '49076219', at]);
    expect(database.query).toHaveBeenCalledWith(CLEAR_ITEM_TEXT, [['set-1']]);
  });
  it('clears by the scan\'s number when its readings never reached the account', async () => {
    const { service, database } = setup();
    await service.remove(user, 'scan-1798149076219');
    expect(database.query).toHaveBeenCalledWith(CLEAR_FINDINGS, ['u1', '49076219', null]);
    expect(database.query).not.toHaveBeenCalledWith(CLEAR_ITEM_TEXT, expect.anything());
  });
  it('reads the scan\'s number from its id', () => {
    expect(planTag('scan-1798149076219')).toBe('49076219');
    expect(planTag('scan-1')).toBeNull();
  });
  it('refuses scan ids that are not plain', () => {
    expect(() => checkClientId('../x')).toThrow();
    expect(() => checkClientId('a'.repeat(65))).toThrow();
    expect(checkClientId('scan-1795461200000')).toBe('scan-1795461200000');
  });
});

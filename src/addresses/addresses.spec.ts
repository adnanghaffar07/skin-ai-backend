import { ValidationPipe } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import type { UsersService } from '../users/users.service.js';
import { AddressesService, SaveAddressDto } from './addresses.js';

const user = { id: 'u1', email: null, displayName: null };
const body: SaveAddressDto = { full_name: 'Jane Doe', phone: '2135550100', phone_country: 'US', country: 'US', street: '12 Main Street', city: 'Los Angeles', region: 'California', postal_code: '90012' };

function setup(answer: (sql: string) => unknown[] = () => []) {
  const query = vi.fn(async (sql: string, _params?: unknown[]) => answer(sql));
  const database = { query, transaction: (work: (db: unknown) => Promise<unknown>) => work({ query }) };
  const service = new AddressesService({ getMe: vi.fn() } as unknown as UsersService, database as unknown as DatabaseService);
  const call = (start: string) => query.mock.calls.find(([sql]) => sql.startsWith(start));
  return { service, call };
}
const having = (n: number) => (sql: string) => (sql.includes('count(*)') ? [{ n }] : sql.includes('returning id') ? [{ id: 'a1' }] : []);

describe('saved addresses', () => {
  it('makes the first address the default without being asked', async () => {
    const { service, call } = setup(having(0));
    await service.add(user, body);
    expect(call('insert')?.[1]).toEqual(['u1', 'Jane Doe', '2135550100', 'US', 'US', '12 Main Street', null, 'Los Angeles', 'California', '90012', true]);
  });

  it('keeps the current default when another address is added', async () => {
    const { service, call } = setup(having(1));
    await service.add(user, body);
    expect(call('insert')?.[1]?.at(-1)).toBe(false);
    expect(call('update')).toBeUndefined();
  });

  it('takes the default away from the old one first when a new default is saved', async () => {
    const { service, call } = setup(having(1));
    await service.add(user, { ...body, is_default: true });
    expect(call('update public.user_addresses set is_default = false')?.[1]).toEqual(['u1']);
    expect(call('insert')?.[1]?.at(-1)).toBe(true);
  });

  it('refuses more than ten', async () => {
    const { service, call } = setup(having(10));
    await expect(service.add(user, body)).rejects.toMatchObject({ status: 409 });
    expect(call('insert')).toBeUndefined();
  });

  it("answers 404 for an address that is not the person's own", async () => {
    const { service } = setup();
    await expect(service.replace(user, 'a9', body)).rejects.toMatchObject({ status: 404 });
  });

  it("removes only from the caller's addresses", async () => {
    const { service, call } = setup();
    await service.remove(user, 'a1');
    expect(call('delete')).toEqual(['delete from public.user_addresses where user_id = $1 and id = $2', ['u1', 'a1']]);
  });

  it('trims text and refuses a phone number that is not digits', async () => {
    const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
    const check = (value: object) => pipe.transform(value, { type: 'body', metatype: SaveAddressDto });
    await expect(check({ ...body, city: ' Los Angeles ' })).resolves.toMatchObject({ city: 'Los Angeles' });
    await expect(check({ ...body, phone: '+1 213' })).rejects.toThrow();
  });
});

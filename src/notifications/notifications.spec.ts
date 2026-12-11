import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import type { UsersService } from '../users/users.service.js';
import { NotificationSettingsDto, NotificationsController, PushDevicesService, RegisterPushDeviceDto } from './notifications.js';

const user = { id: 'u1', email: null, displayName: null };

function setup(answer: (sql: string) => unknown[] = () => []) {
  const database = { query: vi.fn(async (sql: string, _params?: unknown[]) => answer(sql)) };
  const users = { getMe: vi.fn().mockResolvedValue({}) };
  const service = new PushDevicesService(users as unknown as UsersService, database as unknown as DatabaseService);
  return { database, users, service, controller: new NotificationsController(service) };
}

const errors = <T extends object>(type: new () => T, body: object) =>
  validateSync(plainToInstance(type, body) as object).map(error => error.property);

describe('push devices', () => {
  it('accepts a token, a platform and an optional IANA time zone', () => {
    expect(errors(RegisterPushDeviceDto, { token: 'abc:123', platform: 'ios', time_zone: 'America/New_York' })).toEqual([]);
    expect(errors(RegisterPushDeviceDto, { token: 'abc', platform: 'android' })).toEqual([]);
    expect(errors(RegisterPushDeviceDto, { token: 'abc', platform: 'web' })).toEqual(['platform']);
    expect(errors(RegisterPushDeviceDto, { token: 'abc', platform: 'ios', time_zone: 'Mars/Olympus' })).toEqual(['time_zone']);
    expect(errors(RegisterPushDeviceDto, { token: '', platform: 'ios' })).toEqual(['token']);
    expect(errors(RegisterPushDeviceDto, { token: 'x'.repeat(4097), platform: 'ios' })).toEqual(['token']);
    expect(errors(RegisterPushDeviceDto, { token: 'x'.repeat(4096), platform: 'ios' })).toEqual([]);
  });

  it('upserts by token, moving a token to the caller when it belonged to someone else', async () => {
    const { database, users, controller } = setup();
    await expect(controller.register(user, { token: 'tok', platform: 'ios', time_zone: 'Europe/London' })).resolves.toBeUndefined();
    expect(users.getMe).toHaveBeenCalledWith(user);
    const [sql, params] = database.query.mock.calls[0];
    expect(sql).toContain('on conflict (token) do update set user_id = excluded.user_id');
    expect(params).toEqual(['tok', 'u1', 'ios', 'Europe/London']);
  });

  it('keeps the known time zone when the phone does not send one', async () => {
    const { database, service } = setup();
    await service.register(user, { token: 'tok', platform: 'android' });
    expect(database.query.mock.calls[0][0]).toContain('coalesce(excluded.time_zone, public.push_devices.time_zone)');
    expect(database.query.mock.calls[0][1]).toEqual(['tok', 'u1', 'android', null]);
  });

  it("deletes only the caller's own token, and is fine when it is not there", async () => {
    const { database, controller } = setup();
    await expect(controller.remove(user, 'tok')).resolves.toBeUndefined();
    expect(database.query).toHaveBeenCalledWith('delete from public.push_devices where token = $1 and user_id = $2', ['tok', 'u1']);
  });

  it('refuses an over-long token on delete', async () => {
    const { database, service } = setup();
    await expect(service.remove(user, 'x'.repeat(4097))).rejects.toMatchObject({ status: 400 });
    expect(database.query).not.toHaveBeenCalled();
  });
});

describe('notification settings', () => {
  it('reads the switch (on by default) after making sure the profile exists', async () => {
    const { users, service } = setup(sql => (sql.includes('select shopping_notifications') ? [{ shopping_notifications: false }] : []));
    await expect(service.settings(user)).resolves.toEqual({ shopping: false });
    expect(users.getMe).toHaveBeenCalled();
    const empty = setup();
    await expect(empty.service.settings(user)).resolves.toEqual({ shopping: true });
  });

  it("saves the switch on the caller's profile", async () => {
    const { database, users, controller } = setup();
    await expect(controller.saveSettings(user, { shopping: false })).resolves.toEqual({ shopping: false });
    expect(users.getMe).toHaveBeenCalled();
    expect(database.query).toHaveBeenCalledWith('update public.user_profiles set shopping_notifications = $2 where user_id = $1', ['u1', false]);
  });

  it('needs a real boolean', () => {
    expect(errors(NotificationSettingsDto, { shopping: true })).toEqual([]);
    expect(errors(NotificationSettingsDto, { shopping: 'yes' })).toEqual(['shopping']);
    expect(errors(NotificationSettingsDto, {})).toEqual(['shopping']);
  });
});

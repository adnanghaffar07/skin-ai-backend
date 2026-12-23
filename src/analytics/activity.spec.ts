import type { ConfigService } from '@nestjs/config';
import type { DatabaseService } from '../database/database.service.js';
import { ActivityService, funnelSteps, periods } from './activity.js';
import { teamAccounts } from './team-accounts.js';
import { ACTIVITY_EVENTS, AnalyticsService, cleanLocale, cleanProperties, placeOf } from './analytics.js';

const serviceWith = (query: (sql: string, params: unknown[]) => unknown[]) =>
  new ActivityService({ query: (sql: string, params: unknown[]) => Promise.resolve(query(sql, params)) } as unknown as DatabaseService, { get: () => undefined } as unknown as ConfigService);

describe('activity page numbers', () => {
  it('compares with the period of the same length just before', () => {
    expect(periods({ from: '2026-03-01', to: '2026-03-07', tz: 'America/New_York' })).toEqual({
      now: { from: '2026-03-01', to: '2026-03-07', days: 7 },
      before: { from: '2026-02-22', to: '2026-02-28', days: 7 },
      tz: 'America/New_York',
    });
  });

  it('refuses dates that do not exist, periods the wrong way round or too long, and unknown time zones', () => {
    for (const query of [
      { from: '2026-02-31', to: '2026-03-07' },
      { from: '2026-03-07', to: '2026-03-01' },
      { from: '2024-01-01', to: '2026-01-01' },
      { from: '2026-03-01', to: '2026-03-07', tz: 'Mars/Base' },
      { from: '2026-03-01', to: '2026-03-07', tz: '+05:00' },
    ]) {
      expect(() => periods(query)).toThrow();
    }
  });

  it('splits team accounts into whole domains and single addresses', () => {
    expect(teamAccounts(undefined).domains).toEqual(['codeautomation.dev', 'yopmail.com']);
    expect(teamAccounts(' @Example.com, Someone@gmail.com ,')).toEqual({ domains: ['example.com'], emails: ['someone@gmail.com'] });
  });

  it('shows each step as a share of the first, and no share when nobody started', () => {
    const counts = [{ name: 'a', people: 8, times: 20 }, { name: 'b', people: 3, times: 3 }];
    expect(funnelSteps(['a', 'b', 'c'], counts)).toEqual([
      { name: 'a', people: 8, percent: 100 },
      { name: 'b', people: 3, percent: 37.5 },
      { name: 'c', people: 0, percent: 0 },
    ]);
    expect(funnelSteps(['c'], counts)).toEqual([{ name: 'c', people: 0, percent: null }]);
  });

  it('keeps product, screen and counts, and drops anything that could be typed text', () => {
    const product_id = '2d3111d8-cec8-4ab8-b9cd-fde438c26770';
    expect(cleanProperties({ product_id, screen: 'CartHome', quantity: 2, results: 14, method: 'saved_card' })).toEqual({ product_id, screen: 'CartHome', quantity: '2', results: '14', method: 'saved_card' });
    expect(cleanProperties({ query: 'cream for acne', product_id: 'acne', screen: 'my acne', results: 'many' })).toEqual({});
  });

  it('leaves the team out unless asked, and says when full tracking began', async () => {
    const asked: unknown[][] = [];
    const service = serviceWith((sql, params) => {
      asked.push(params ?? []);
      return sql.includes("name = 'app_opened'") ? [{ since: null }] : [];
    });
    const result = await service.overview({ from: '2026-12-01', to: '2026-12-31' });
    expect(result.full_tracking_since).toBeNull();
    expect(asked[0]).toEqual(['2026-12-01', '2026-12-31', 'UTC', false, ['codeautomation.dev', 'yopmail.com'], [], null, null]);
    await service.overview({ from: '2026-12-01', to: '2026-12-31', include_team: true, country: 'US', platform: 'ios' });
    expect(asked[7]!.slice(3)).toEqual([true, ['codeautomation.dev', 'yopmail.com'], [], 'US', 'ios']);
  });

  it('answers 404 for a person who does not exist', async () => {
    await expect(serviceWith(() => []).person({ kind: 'phone', id: '2d3111d8-cec8-4ab8-b9cd-fde438c26770' })).rejects.toMatchObject({ status: 404 });
  });

  it('has names that fit the database column', () => {
    expect(ACTIVITY_EVENTS.every((name) => name.length <= 40)).toBe(true);
  });

  it('reads the place from the hosting edge, and ignores odd values', () => {
    const from = (values: Record<string, string>) => placeOf((name) => values[name]);
    expect(from({ 'x-vercel-ip-country': 'BR', 'x-vercel-ip-country-region': 'SP', 'x-vercel-ip-city': 'S%C3%A3o%20Paulo' })).toEqual({ country: 'BR', region: 'SP', city: 'São Paulo' });
    expect(from({ 'x-vercel-ip-city': '%E0%A4%A', 'x-vercel-ip-country': 'usa' })).toEqual({ country: null, region: null, city: null });
    expect(from({ 'x-vercel-ip-city': '<b>x</b>' }).city).toBeNull();
    expect(from({})).toEqual({ country: null, region: null, city: null });
  });

  it('accepts every phone language, so nobody is left out for it', () => {
    expect(cleanLocale('zh-Hans-CN')).toBe('zh-Hans-CN');
    expect(cleanLocale('en-US-u-hc-h23')).toBe('en-US-u');
    expect(cleanLocale('en')).toBe('en');
    expect(cleanLocale('')).toBeNull();
    expect(cleanLocale(undefined)).toBeNull();
  });

  it('corrects a phone with the wrong clock, keeps event ids, and leaves small delays alone', async () => {
    const sent: unknown[][] = [];
    const service = new AnalyticsService({ query: (_: string, params: unknown[]) => Promise.resolve(sent.push(params)) } as unknown as DatabaseService);
    const now = new Date('2026-12-24T12:00:00Z');
    const nowhere = { country: null, region: null, city: null };
    const anonymous_id = '2d3111d8-cec8-4ab8-b9cd-fde438c26770';
    const id = '34398ee0-cdd5-4045-ba25-a45d0f537021';
    // The phone thinks it is a year earlier: without the correction this event would be dropped as too old.
    await service.record({ anonymous_id, sent_at: '2025-12-24T12:00:00Z', events: [{ id, name: 'app_opened', occurred_at: '2025-12-24T11:59:00Z' }] }, null, nowhere, now);
    expect(JSON.parse(sent[0]![7] as string)[0]).toMatchObject({ id, occurred_at: '2026-12-24T11:59:00.000Z' });
    await service.record({ anonymous_id, sent_at: '2026-12-24T11:59:30Z', events: [{ name: 'app_opened', occurred_at: '2026-12-24T11:59:00Z' }] }, null, nowhere, now);
    expect(JSON.parse(sent[1]![7] as string)[0].occurred_at).toBe('2026-12-24T11:59:00.000Z');
  });
});

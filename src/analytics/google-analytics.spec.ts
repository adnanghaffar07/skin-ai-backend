import type { ConfigService } from '@nestjs/config';
import type { DatabaseService } from '../database/database.service.js';
import { ACTIVITY_EVENTS, ANALYTICS_EVENTS, AnalyticsService } from './analytics.js';
import { clientId, GoogleAnalyticsService, googleRequests, type Phone, toGoogle } from './google-analytics.js';

const NOW = new Date('2026-12-24T12:00:00Z');
const PHONE_ID = '2d3111d8-cec8-4ab8-b9cd-fde438c26770';
const PRODUCT = '34398ee0-cdd5-4045-ba25-a45d0f537021';
const USER = '9a744f9c-ca06-4606-8b51-4bdc2574d957';
const phone: Phone = { anonymousId: PHONE_ID, sessionId: 1798113600, platform: 'android', osVersion: '36', appVersion: '1.0.6', device: 'samsung SM-G991B', locale: 'en-US', country: 'US', region: 'TX', city: 'Austin' };
const order = { number: 1072, currency_code: 'USD', subtotal_amount: '40.00', shipping_amount: '8.29' };
const event = (name: string, properties: Record<string, string> = {}, occurred_at = '2026-12-24T11:59:00Z') => ({ name, occurred_at, properties });

const setUp = (context: { is_test: boolean; paid_order: unknown } | Error = { is_test: false, paid_order: null }, env: Record<string, string> = { GA4_MEASUREMENT_ID: 'G-TEST1', GA4_API_SECRET: 'hush' }) => {
  const query = vi.fn(() => (context instanceof Error ? Promise.reject(context) : Promise.resolve([context])));
  const service = new GoogleAnalyticsService({ query } as unknown as DatabaseService, { get: (key: string) => env[key] } as unknown as ConfigService);
  const fetch = vi.fn((_url: string, _init: { body: string }) => Promise.resolve(new Response(null, { status: 204 })));
  vi.stubGlobal('fetch', fetch);
  return { service, fetch, query };
};

describe('google analytics copy', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('never sends anything about skin, whatever is added later', () => {
    const sent = [...ANALYTICS_EVENTS, ...ACTIVITY_EVENTS].filter((name) => toGoogle(event(name, { screen: 'Home' }), order));
    expect(sent.sort()).toEqual(
      ['app_left', 'app_opened', 'cart_added', 'cart_removed', 'checkout_started', 'guest_continued', 'onboarding_started', 'order_paid', 'payment_failed', 'payment_started', 'product_viewed', 'registration_completed', 'screen_viewed', 'search_used', 'wishlist_added'].sort(),
    );
    for (const screen of ['FaceScan', 'Question', 'Diary', 'RoutineHome', 'SkinReport', 'SkinPreferences', 'SomethingNew']) {
      expect(toGoogle(event('screen_viewed', { screen }), null)).toBeNull();
    }
  });

  it('holds no Clara ids and no product, and refuses ads', () => {
    const [body] = googleRequests([event('product_viewed', { product_id: PRODUCT }), event('cart_added', { product_id: PRODUCT, quantity: '2' }), event('order_paid')], phone, order, 'hush', NOW);
    const text = JSON.stringify(body);
    expect(text).not.toContain(PRODUCT);
    expect(text).not.toContain(PHONE_ID);
    expect(body).toMatchObject({
      consent: { ad_user_data: 'DENIED', ad_personalization: 'DENIED' },
      user_location: { country_id: 'US', region_id: 'US-TX', city: 'Austin' },
      device: { category: 'mobile', operating_system: 'Android', brand: 'samsung', model: 'SM-G991B', language: 'en' },
      events: [{ name: 'view_item' }, { name: 'add_to_cart' }, { name: 'purchase', params: { transaction_id: '1072', value: 40, shipping: 8.29, currency: 'USD', session_id: '1798113600' } }],
    });
    expect(clientId(PHONE_ID, 'hush')).toMatch(/^\d+\.\d+$/);
    expect(clientId(PHONE_ID, 'hush')).not.toBe(clientId(PHONE_ID, 'other'));
  });

  it('gives what Google requires: a browser, and a state with every US place', () => {
    const shared = (more: Partial<Phone>) => googleRequests([event('cart_added')], { ...phone, ...more }, null, 'hush', NOW)[0]!;
    expect(shared({}).device).toMatchObject({ browser: 'Clara app', browser_version: '1.0.6' });
    expect(shared({ region: null })).not.toHaveProperty('user_location');
    expect(shared({ country: 'PK', region: null, city: null }).user_location).toEqual({ country_id: 'PK' });
  });

  it('describes a website visitor by their browser, not as the app', () => {
    const device = (more: Partial<Phone>) => googleRequests([event('cart_added')], { ...phone, platform: 'web', ...more }, null, 'hush', NOW)[0]!.device;
    expect(device({ device: 'Chrome on Windows', osVersion: 'Windows' })).toEqual({ category: 'desktop', browser: 'Chrome', operating_system: 'Windows', language: 'en' });
    expect(device({ device: 'Safari on iPhone', osVersion: 'iOS' })).toMatchObject({ category: 'mobile', browser: 'Safari' });
    expect(device({ device: 'Safari on iPad', osVersion: 'iOS' })).toMatchObject({ category: 'tablet' });
  });

  it('keeps to 25 events a request and 72 hours', () => {
    const many = Array.from({ length: 30 }, () => event('cart_added'));
    expect(googleRequests(many, phone, null, 'hush', NOW).map((body) => (body.events as unknown[]).length)).toEqual([25, 5]);
    expect(googleRequests([event('cart_added', {}, '2026-12-20T00:00:00Z')], phone, null, 'hush', NOW)).toEqual([]);
  });

  it('sends for a customer, and not for testers, Europe, an unknown country, or without the keys', async () => {
    const recent = [event('cart_added', {}, new Date().toISOString())];
    const ok = setUp();
    await ok.service.share(recent, phone, USER);
    expect(ok.fetch).toHaveBeenCalledTimes(1);
    expect(ok.fetch.mock.calls[0]![0]).toBe('https://www.google-analytics.com/mp/collect?measurement_id=G-TEST1&api_secret=hush');

    const tester = setUp({ is_test: true, paid_order: null });
    await tester.service.share(recent, phone, USER);
    expect(tester.fetch).not.toHaveBeenCalled();

    const abroad = setUp();
    await abroad.service.share(recent, { ...phone, country: 'DE' }, USER);
    await abroad.service.share(recent, { ...phone, country: null }, USER);
    expect(abroad.fetch).not.toHaveBeenCalled();

    const off = setUp(undefined, {});
    await off.service.share(recent, phone, USER);
    expect(off.query).not.toHaveBeenCalled();
  });

  it('never fails when Google or the database does', async () => {
    const recent = [event('cart_added', {}, new Date().toISOString())];
    const down = setUp();
    down.fetch.mockRejectedValue(new TypeError('no network'));
    await expect(down.service.share(recent, phone, null)).resolves.toBeUndefined();
    await expect(setUp(new Error('db down')).service.share(recent, phone, null)).resolves.toBeUndefined();
  });

  it('is asked only when the switch is on, and only about events that were new', async () => {
    const share = vi.fn(() => Promise.resolve());
    const run = (share_usage: boolean | undefined, saved: unknown[]) =>
      new AnalyticsService({ query: () => Promise.resolve(saved) } as unknown as DatabaseService, { share } as unknown as GoogleAnalyticsService).record(
        { anonymous_id: PHONE_ID, share_usage, events: [{ name: 'cart_added', occurred_at: NOW.toISOString() }] },
        null,
        { country: 'US', region: null, city: null },
        NOW,
      );
    await run(undefined, [event('cart_added')]);
    await run(false, [event('cart_added')]);
    await run(true, []);
    expect(share).not.toHaveBeenCalled();
    await run(true, [event('cart_added')]);
    expect(share).toHaveBeenCalledTimes(1);
  });
});

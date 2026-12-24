import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { UsersService } from '../users/users.service.js';
import type { CreateOrderDto } from './dto/order.dto.js';
import type { OrderableProduct, OrderRow, OrdersRepository } from './orders.repository.js';
import type { OrderEmailsService } from './order-emails.js';
import type { AiRecommender } from '../ai/ai-recommender.js';
import type { ProductIntakeRepository } from '../ai/product-intake.repository.js';
import { OrdersService } from './orders.service.js';
import { StripeError, type StripeClient } from './stripe.js';
import type { StripeCustomersService } from './stripe-customers.js';
import type { AlertsService } from '../alerts/alerts.js';

const user = { id: 'u1', email: null, displayName: null };
const SECRET = 'whsec_test';

const product = (id: string, amount: string, over: Partial<OrderableProduct> = {}): OrderableProduct => ({
  id,
  name: `Product ${id}`,
  brand: 'CeraVe',
  image_url: `https://img/${id}.jpg`,
  currency_code: 'USD',
  amount,
  retailer_name: 'Target',
  retailer_url: `https://target.com/${id}`,
  retailer_external_id: id,
  store_amount: '10.00',
  in_stock: true,
  offer_source: 'ai',
  offer_checked_at: new Date(),
  ...over,
});

const order = (over: Partial<OrderRow> = {}): OrderRow => ({
  id: 'o1',
  number: '100001',
  status: 'pending_payment',
  market_code: 'US',
  currency_code: 'USD',
  subtotal_amount: '50.86',
  shipping_option: 'express',
  shipping_amount: '6.00',
  total_amount: '56.86',
  contact_name: 'Jane Doe',
  contact_email: 'jane@example.com',
  contact_phone: '+1 555 010 0100',
  shipping_address: '1 Main St, Springfield, IL 62701',
  shipping_country: 'US',
  delivery_note: null,
  payment_session_id: null,
  payment_session_url: null,
  carrier: null,
  tracking_number: null,
  paid_at: null,
  ordered_from_store_at: null,
  shipped_at: null,
  delivered_at: null,
  cancelled_at: null,
  refunded_at: null,
  created_at: new Date('2026-11-21T10:00:00Z'),
  ...over,
});

const body = (over: Partial<CreateOrderDto> = {}): CreateOrderDto => ({
  items: [
    { product_id: 'a', quantity: 1 },
    { product_id: 'b', quantity: 1 },
    { product_id: 'a', quantity: 1 },
  ],
  shipping_option: 'express',
  market_code: 'US',
  full_name: 'Jane Doe',
  email: 'jane@example.com',
  phone: '+1 555 010 0100',
  shipping_address: '1 Main St, Springfield, IL 62701',
  shipping_country: 'US',
  ...over,
});

type Live = { checkProducts?: ReturnType<typeof vi.fn>; applyCheck?: ReturnType<typeof vi.fn> };

/** Settings the tests switch on and off (Stripe's publishable key turns the in-app payment sheet on). */
const settings: { publishableKey?: string } = {};

type Extra = { customers?: Partial<Record<keyof StripeCustomersService, unknown>>; alerts?: { notify: ReturnType<typeof vi.fn> } };

function build(repo: Partial<Record<keyof OrdersRepository, unknown>> = {}, stripe: Partial<StripeClient> | null = {}, live: Live | null = null, extra: Extra = {}) {
  const repository = {
    findByIdempotencyKey: vi.fn().mockResolvedValue(null),
    loadProducts: vi.fn().mockResolvedValue([product('a', '19.52'), product('b', '11.82')]),
    create: vi.fn().mockResolvedValue(order()),
    itemsFor: vi.fn().mockResolvedValue([]),
    setPaymentSession: vi.fn().mockResolvedValue(undefined),
    findOrderTotal: vi.fn().mockResolvedValue([{ total_amount: '56.86', currency_code: 'USD' }]),
    markPaid: vi.fn().mockResolvedValue(true),
    markPaymentExpired: vi.fn().mockResolvedValue(true),
    ...repo,
  };
  const client = stripe
    ? { createCheckoutSession: vi.fn().mockResolvedValue({ id: 'cs_1', url: 'https://checkout.stripe.com/c/cs_1' }), ...stripe }
    : null;
  const config = { get: (key: string) => ({ STRIPE_WEBHOOK_SECRET: SECRET, PUBLIC_BASE_URL: 'https://api.test', STRIPE_PUBLISHABLE_KEY: settings.publishableKey })[key] };
  const emails = { send: vi.fn().mockResolvedValue('sent'), notifyTeam: vi.fn().mockResolvedValue('sent') };
  const service = new OrdersService(
    { getMe: vi.fn().mockResolvedValue({}) } as unknown as UsersService,
    repository as unknown as OrdersRepository,
    config as unknown as ConfigService,
    emails as unknown as OrderEmailsService,
    client as unknown as StripeClient | null,
    (live ? { checkProducts: live.checkProducts ?? vi.fn().mockResolvedValue(null) } : null) as unknown as AiRecommender | null,
    (live ? { applyCheck: live.applyCheck ?? vi.fn() } : null) as unknown as ProductIntakeRepository | null,
    live ? 850 : null,
    (extra.customers ?? null) as unknown as StripeCustomersService | null,
    (extra.alerts ?? null) as unknown as AlertsService | null,
  );
  return { service, repository, client, emails };
}

describe('OrdersService.create', () => {
  it('needs an Idempotency-Key', async () => {
    await expect(build().service.create(user, undefined, body())).rejects.toMatchObject({ status: 400 });
  });

  it('answers 503 while payments are off', async () => {
    await expect(build({}, null).service.create(user, 'k', body())).rejects.toMatchObject({ status: 503 });
  });

  it("prices the order from Clara's catalogue and adds delivery, merging the same product", async () => {
    const { service, repository, client } = build();
    const created = await service.create(user, 'k', body());
    const saved = (repository.create as ReturnType<typeof vi.fn>).mock.calls[0]![0];
    // a: 2 x 19.52 = 39.04, b: 11.82 -> 50.86, express (USA) 12.95 -> 63.81
    expect(saved.items.map((i: { product: { id: string }; quantity: number; line: string }) => [i.product.id, i.quantity, i.line])).toEqual([
      ['a', 2, '39.04'],
      ['b', 1, '11.82'],
    ]);
    expect(saved).toMatchObject({ subtotal: '50.86', shipping: '12.95', total: '63.81', currency: 'USD', shippingCountry: 'US' });
    expect(saved.items[0].product.retailer_url).toBe('https://target.com/a');
    expect(client!.createCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: 'o1', shippingCents: 600, successUrl: 'https://api.test/api/v1/payments/return?result=success&order=o1' }),
      'clara-order-o1',
    );
    expect(repository.setPaymentSession).toHaveBeenCalledWith('o1', 'cs_1', 'https://checkout.stripe.com/c/cs_1');
    expect(created.checkout_url).toBe('https://checkout.stripe.com/c/cs_1');
  });

  it('prices international delivery by the order total and keeps the delivery country', async () => {
    const { service, repository } = build();
    await service.create(user, 'k-intl', body({ shipping_option: 'intl_standard', shipping_country: 'PK' }));
    const saved = (repository.create as ReturnType<typeof vi.fn>).mock.calls[0]![0];
    // $50.86 of items is under the $75 needed for free international standard delivery: $9.99
    expect(saved).toMatchObject({ shippingOption: 'intl_standard', shipping: '9.99', total: '60.85', shippingCountry: 'PK' });
  });

  it('makes USA/Canada standard delivery free from $50 of items', async () => {
    const { service, repository } = build();
    await service.create(user, 'k-free', body({ shipping_option: 'standard', shipping_country: 'CA' }));
    const saved = (repository.create as ReturnType<typeof vi.fn>).mock.calls[0]![0];
    expect(saved).toMatchObject({ shipping: '0.00', total: '50.86', shippingCountry: 'CA' });
  });

  it('only allows the options for the delivery country', async () => {
    const { service } = build();
    await expect(service.create(user, 'k1', body({ shipping_option: 'intl_fast', shipping_country: 'US' }))).rejects.toMatchObject({ status: 400 });
    await expect(service.create(user, 'k2', body({ shipping_option: 'intl_standard', shipping_country: 'CA' }))).rejects.toMatchObject({ status: 400 });
    await expect(service.create(user, 'k3', body({ shipping_option: 'standard', shipping_country: 'PK' }))).rejects.toMatchObject({ status: 400 });
    await expect(service.create(user, 'k4', body({ shipping_option: 'next_day', shipping_country: 'GB' }))).rejects.toMatchObject({ status: 400 });
    // An older app sends no country: USA options still work.
    await expect(service.create(user, 'k5', body({ shipping_option: 'next_day' }))).resolves.toBeDefined();
  });

  it('refuses products that are gone, have no price or are out of stock', async () => {
    const { service, repository } = build({
      loadProducts: vi.fn().mockResolvedValue([product('a', '19.52', { in_stock: false })]),
    });
    await expect(service.create(user, 'k', body())).rejects.toMatchObject({ status: 409 });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('returns the same order and payment page for a repeated request', async () => {
    const existing = order({ payment_session_id: 'cs_1', payment_session_url: 'https://checkout.stripe.com/c/cs_1' });
    const { service, repository, client } = build({ findByIdempotencyKey: vi.fn().mockResolvedValue(existing) });
    const again = await service.create(user, 'k', body());
    expect(again.checkout_url).toBe('https://checkout.stripe.com/c/cs_1');
    expect(repository.create).not.toHaveBeenCalled();
    expect(client!.createCheckoutSession).not.toHaveBeenCalled();
  });

  it('answers 502 when Stripe fails, leaving the order to retry with the same key', async () => {
    const { service } = build({}, { createCheckoutSession: vi.fn().mockRejectedValue(new Error('timeout')) });
    await expect(service.create(user, 'k', body())).rejects.toMatchObject({ status: 502 });
  });
});

describe('OrdersService.create: live price and stock check before charging', () => {
  const ok = (external_id: string, amount: string) => ({ external_id, status: 'ok', price: { amount, currency: 'USD' }, in_stock: true, url: `https://s.com/${external_id}` });

  it('charges as normal when the store price is unchanged, saving the fresh check', async () => {
    const checkProducts = vi.fn().mockResolvedValue([ok('a', '18.00'), ok('b', '10.90')]);
    // Clara's price after the markup is what is already saved, so nothing changed.
    const applyCheck = vi.fn(async (id: string) => (id === 'a' ? '19.52' : '11.82'));
    const { service, repository } = build({}, {}, { checkProducts, applyCheck });
    await service.create(user, 'k', body());
    expect(checkProducts).toHaveBeenCalledWith(['a', 'b'], 'US');
    expect(applyCheck).toHaveBeenCalledWith('a', 'US', 'a', { amount: '18.00', currency: 'USD', inStock: true, url: 'https://s.com/a' }, 850);
    expect(repository.loadProducts).toHaveBeenCalledTimes(2);
    expect(repository.create).toHaveBeenCalled();
  });

  it('stops the order and names the product when the store changed its price', async () => {
    const applyCheck = vi.fn(async (id: string) => (id === 'a' ? '21.70' : '11.82'));
    const { service, repository } = build({}, {}, { checkProducts: vi.fn().mockResolvedValue([ok('a', '20.00'), ok('b', '10.90')]), applyCheck });
    await expect(service.create(user, 'k', body())).rejects.toMatchObject({
      status: 409,
      response: { code: 'PRICE_CHANGED', message: expect.stringContaining('Product a is now $21.70') },
    });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('stops the order when the store sold out or no longer has the product, and saves it as out of stock', async () => {
    const applyCheck = vi.fn(async () => '19.52');
    const checks = [{ ...ok('a', '18.00'), status: 'out_of_stock', in_stock: false }];
    const { service, repository } = build({}, {}, { checkProducts: vi.fn().mockResolvedValue(checks), applyCheck });
    await expect(service.create(user, 'k', body())).rejects.toMatchObject({
      status: 409,
      response: { code: 'PRODUCT_UNAVAILABLE', message: 'Product a and Product b are no longer available at the store. Remove them from your cart to continue.' },
    });
    expect(applyCheck).toHaveBeenCalledWith('b', 'US', 'b', expect.objectContaining({ inStock: false }), 850);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('refuses to charge a price older than 10 minutes when the check cannot be done', async () => {
    const stale = vi.fn().mockResolvedValue([product('a', '19.52', { offer_checked_at: new Date(Date.now() - 11 * 60 * 1000) })]);
    const { service, repository } = build({ loadProducts: stale }, {}, { checkProducts: vi.fn().mockRejectedValue(new Error('502')) });
    await expect(service.create(user, 'k', body())).rejects.toMatchObject({ status: 503, response: { code: 'PRICE_CHECK_FAILED' } });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('uses a price checked in the last 10 minutes when the check cannot be done', async () => {
    const { service, repository } = build({}, {}, { checkProducts: vi.fn().mockRejectedValue(new Error('502')) });
    await service.create(user, 'k', body());
    expect(repository.create).toHaveBeenCalled();
  });

  it('does not check products that did not come from the AI service', async () => {
    const checkProducts = vi.fn();
    const manual = vi.fn().mockResolvedValue([product('a', '19.52', { offer_source: 'manual' }), product('b', '11.82', { offer_source: null })]);
    const { service } = build({ loadProducts: manual }, {}, { checkProducts });
    await service.create(user, 'k', body());
    expect(checkProducts).not.toHaveBeenCalled();
  });
});

describe('OrdersService.checkStock (wishlist recheck, AI service doc Dec 2026)', () => {
  const ok = (external_id: string, amount: string) => ({ external_id, status: 'ok', price: { amount, currency: 'USD' }, in_stock: true, url: `https://s.com/${external_id}` });

  it('saves what the store says now: back in stock, or out of stock with the last price', async () => {
    const checkProducts = vi.fn().mockResolvedValue([ok('a', '18.00'), { external_id: 'b', status: 'out_of_stock', price: null, in_stock: false, url: null }]);
    const applyCheck = vi.fn().mockResolvedValue('19.52');
    const { service, repository } = build({}, {}, { checkProducts, applyCheck });
    const result = await service.checkStock(['a', 'b', 'a'], 'US');
    expect(checkProducts).toHaveBeenCalledWith(['a', 'b'], 'US');
    expect(applyCheck).toHaveBeenCalledWith('a', 'US', 'a', { amount: '18.00', currency: 'USD', inStock: true, url: 'https://s.com/a' }, 850);
    expect(applyCheck).toHaveBeenCalledWith('b', 'US', 'b', expect.objectContaining({ inStock: false }), 850);
    // Reloaded after saving, so the answer is the saved state.
    expect(repository.loadProducts).toHaveBeenCalledTimes(2);
    expect(result.checked).toBe(true);
    expect(result.items.map((item) => item.product_id)).toEqual(['a', 'b']);
  });

  it('keeps a product the store does not know right now as it was (try again later)', async () => {
    const applyCheck = vi.fn();
    const { service } = build({}, {}, { checkProducts: vi.fn().mockResolvedValue([{ external_id: 'a', status: 'not_found', price: null, in_stock: false, url: null }]), applyCheck });
    await service.checkStock(['a'], 'US');
    expect(applyCheck).not.toHaveBeenCalled();
  });

  it('returns the last known values, unchecked, when the store cannot be reached', async () => {
    const { service } = build({}, {}, { checkProducts: vi.fn().mockRejectedValue(new Error('502')) });
    const result = await service.checkStock(['a'], 'US');
    expect(result.checked).toBe(false);
    expect(result.items.length).toBeGreaterThan(0);
  });

  it('asks nothing for an empty list', async () => {
    const checkProducts = vi.fn();
    const { service } = build({}, {}, { checkProducts });
    expect(await service.checkStock([], 'US')).toEqual({ items: [], checked: true });
    expect(checkProducts).not.toHaveBeenCalled();
  });
});

describe('OrdersService.refreshLiveOffers (daily job)', () => {
  it('saves fresh prices and hides products the store no longer has', async () => {
    const listLiveOffers = vi.fn().mockResolvedValue([
      { product_id: 'a', market_code: 'US', external_id: '111', store_amount: '18.00', store_currency_code: 'USD' },
      { product_id: 'b', market_code: 'US', external_id: 'old-slug', store_amount: '12.20', store_currency_code: 'USD' },
      { product_id: 'c', market_code: 'US', external_id: '222', store_amount: '9.00', store_currency_code: 'USD' },
    ]);
    const checkProducts = vi.fn().mockResolvedValue([
      { external_id: '111', status: 'ok', price: { amount: '18.00', currency: 'USD' }, in_stock: true, url: 'https://s.com/111' },
      { external_id: 'old-slug', status: 'not_found', price: null, in_stock: false, url: null },
      { external_id: '222', status: 'ok', price: { amount: '10.00', currency: 'USD' }, in_stock: true, url: 'https://s.com/222' },
    ]);
    const applyCheck = vi.fn().mockResolvedValue('0.00');
    const { service } = build({ listLiveOffers }, {}, { checkProducts, applyCheck });
    expect(await service.refreshLiveOffers()).toEqual({ checked: 3, unavailable: 1, repriced: 1 });
    expect(applyCheck).toHaveBeenCalledWith('b', 'US', 'old-slug', { amount: '12.20', currency: 'USD', inStock: false, url: null }, 850);
    expect(applyCheck).toHaveBeenCalledWith('c', 'US', '222', { amount: '10.00', currency: 'USD', inStock: true, url: 'https://s.com/222' }, 850);
  });

  it('does nothing without the AI service', async () => {
    expect(await build().service.refreshLiveOffers()).toEqual({ checked: 0, unavailable: 0, repriced: 0 });
  });
});

describe('OrdersService.handleStripeEvent', () => {
  const event = (type: string, object: Record<string, unknown>) =>
    Buffer.from(JSON.stringify({ id: 'evt_1', type, data: { object: { id: 'cs_1', client_reference_id: 'o1', ...object } } }));
  const signed = (raw: Buffer) => {
    const t = Math.floor(Date.now() / 1000);
    return `t=${t},v1=${createHmac('sha256', SECRET).update(`${t}.${raw.toString()}`).digest('hex')}`;
  };

  it('rejects an event without a valid signature', async () => {
    const raw = event('checkout.session.completed', { payment_status: 'paid', amount_total: 5686, currency: 'usd' });
    await expect(build().service.handleStripeEvent(raw, 't=1,v1=bad')).rejects.toMatchObject({ status: 400 });
  });

  it('marks the order paid when the amount matches', async () => {
    const { service, repository, emails } = build();
    const raw = event('checkout.session.completed', { payment_status: 'paid', amount_total: 5686, currency: 'usd', payment_intent: 'pi_1' });
    await service.handleStripeEvent(raw, signed(raw));
    expect(repository.markPaid).toHaveBeenCalledWith('o1', 'cs_1', 'pi_1');
    expect(emails.send).toHaveBeenCalledWith('o1', 'paid');
    expect(emails.notifyTeam).toHaveBeenCalledWith('o1');
  });

  it('does not mark the order paid when the amount differs', async () => {
    const { service, repository, emails } = build();
    const raw = event('checkout.session.completed', { payment_status: 'paid', amount_total: 100, currency: 'usd' });
    await service.handleStripeEvent(raw, signed(raw));
    expect(repository.markPaid).not.toHaveBeenCalled();
    expect(emails.send).not.toHaveBeenCalled();
  });

  it('waits when the payment is not settled yet', async () => {
    const { service, repository } = build();
    const raw = event('checkout.session.completed', { payment_status: 'unpaid', amount_total: 5686, currency: 'usd' });
    await service.handleStripeEvent(raw, signed(raw));
    expect(repository.markPaid).not.toHaveBeenCalled();
  });

  it('cancels the order when the payment page expires', async () => {
    const { service, repository } = build();
    const raw = event('checkout.session.expired', {});
    await service.handleStripeEvent(raw, signed(raw));
    expect(repository.markPaymentExpired).toHaveBeenCalledWith('o1', 'cs_1');
  });
});

describe('OrdersService payment check (safety net when the webhook does not arrive)', () => {
  const waiting = order({ payment_session_id: 'cs_1', payment_session_url: 'https://checkout.stripe.com/c/cs_1' });
  const session = (over: Record<string, unknown> = {}) => ({
    id: 'cs_1',
    status: 'complete',
    payment_status: 'paid',
    amount_total: 5686,
    currency: 'usd',
    payment_intent: 'pi_1',
    ...over,
  });

  it('marks a waiting order paid when Stripe says it was paid, and sends the email once', async () => {
    const getCheckoutSession = vi.fn().mockResolvedValue(session());
    const findForUser = vi.fn().mockResolvedValueOnce(waiting).mockResolvedValueOnce({ ...waiting, status: 'paid' });
    const { service, repository, emails } = build({ findForUser }, { getCheckoutSession });
    const result = await service.get(user, 'o1');
    expect(getCheckoutSession).toHaveBeenCalledWith('cs_1');
    expect(repository.markPaid).toHaveBeenCalledWith('o1', 'cs_1', 'pi_1');
    expect(emails.send).toHaveBeenCalledWith('o1', 'paid');
    expect(emails.notifyTeam).toHaveBeenCalledWith('o1');
    expect(result).toMatchObject({ status: 'paid', checkout_url: null });
  });

  it('does not mark it paid when Stripe charged a different amount', async () => {
    const { service, repository, emails } = build({}, { getCheckoutSession: vi.fn().mockResolvedValue(session({ amount_total: 100 })) });
    expect(await service.syncPayment(waiting)).toBeNull();
    expect(repository.markPaid).not.toHaveBeenCalled();
    expect(emails.send).not.toHaveBeenCalled();
  });

  it('leaves an open, unpaid page alone', async () => {
    const { service, repository } = build({}, { getCheckoutSession: vi.fn().mockResolvedValue(session({ status: 'open', payment_status: 'unpaid' })) });
    expect(await service.syncPayment(waiting)).toBeNull();
    expect(repository.markPaid).not.toHaveBeenCalled();
    expect(repository.markPaymentExpired).not.toHaveBeenCalled();
  });

  it('cancels the order when Stripe says the page expired unpaid', async () => {
    const { service, repository } = build({}, { getCheckoutSession: vi.fn().mockResolvedValue(session({ status: 'expired', payment_status: 'unpaid' })) });
    expect(await service.syncPayment(waiting)).toBe('expired');
    expect(repository.markPaymentExpired).toHaveBeenCalledWith('o1', 'cs_1');
  });

  it('does not call Stripe for paid orders, orders without a page, or with payments off', async () => {
    const getCheckoutSession = vi.fn();
    const { service } = build({}, { getCheckoutSession });
    expect(await service.syncPayment(order({ status: 'paid', payment_session_id: 'cs_1' }))).toBeNull();
    expect(await service.syncPayment(order())).toBeNull();
    expect(getCheckoutSession).not.toHaveBeenCalled();
    expect(await build({}, null).service.syncPayment(waiting)).toBeNull();
  });

  it('keeps the order as it was when Stripe cannot be reached', async () => {
    const { service, repository } = build({}, { getCheckoutSession: vi.fn().mockRejectedValue(new Error('timeout')) });
    expect(await service.syncPayment(waiting)).toBeNull();
    expect(repository.markPaid).not.toHaveBeenCalled();
  });

  it('checks waiting orders in the list and reloads it when one changed', async () => {
    const listForUser = vi.fn().mockResolvedValueOnce([waiting, order({ id: 'o2', status: 'paid' })]).mockResolvedValueOnce([{ ...waiting, status: 'paid' }]);
    const getCheckoutSession = vi.fn().mockResolvedValue(session());
    const { service } = build({ listForUser }, { getCheckoutSession });
    const { items } = await service.list(user);
    expect(getCheckoutSession).toHaveBeenCalledTimes(1);
    expect(listForUser).toHaveBeenCalledTimes(2);
    expect(items[0]).toMatchObject({ status: 'paid' });
  });

  it('the daily sweep counts what it changed', async () => {
    const listPendingPayments = vi.fn().mockResolvedValue([waiting, order({ id: 'o2', payment_session_id: 'cs_2' })]);
    const getCheckoutSession = vi.fn(async (id: string) => (id === 'cs_1' ? session() : session({ id: 'cs_2', status: 'expired', payment_status: 'unpaid' })));
    const { service } = build({ listPendingPayments }, { getCheckoutSession });
    expect(await service.syncPendingPayments()).toEqual({ checked: 2, paid: 1, expired: 1 });
  });
});


describe('in-app payment (Stripe payment sheet)', () => {
  const intent = (over: Record<string, unknown> = {}) => ({
    id: 'pi_1',
    object: 'payment_intent',
    status: 'requires_payment_method',
    amount: 5686,
    amount_received: 0,
    currency: 'usd',
    client_secret: 'pi_1_secret_x',
    metadata: { order_id: 'o1', flow: 'payment_sheet' },
    ...over,
  });
  const withKey = <T>(fn: () => Promise<T>) => async () => {
    settings.publishableKey = 'pk_test_abc123';
    try {
      await fn();
    } finally {
      settings.publishableKey = undefined;
    }
  };

  it('is offered only when Stripe and its publishable key are both set', withKey(async () => {
    expect(build().service.paymentsConfig().payment_sheet_enabled).toBe(true);
    expect(build({}, null).service.paymentsConfig().payment_sheet_enabled).toBe(false);
    settings.publishableKey = 'not-a-key';
    expect(build().service.paymentsConfig().payment_sheet_enabled).toBe(false);
  }));

  it("charges the order's exact total once and hands the app only the client secret", withKey(async () => {
    const createPaymentIntent = vi.fn().mockResolvedValue(intent());
    const { service, client, repository } = build({ setPaymentIntent: vi.fn().mockResolvedValue(true) }, { createPaymentIntent });
    const created = await service.create(user, 'k', body({ payment_flow: 'sheet' }));
    expect(createPaymentIntent).toHaveBeenCalledWith({ orderId: 'o1', orderNumber: '100001', amountCents: 5686, currency: 'USD' }, 'clara-order-o1-sheet');
    expect(repository.setPaymentIntent).toHaveBeenCalledWith('o1', 'pi_1');
    expect(client!.createCheckoutSession).not.toHaveBeenCalled();
    expect(created).toMatchObject({ checkout_url: null, payment_sheet: { client_secret: 'pi_1_secret_x', publishable_key: 'pk_test_abc123' } });
  }));

  it("uses Stripe's page when the publishable key is missing", async () => {
    const createPaymentIntent = vi.fn();
    const { service, client } = build({}, { createPaymentIntent });
    const created = await service.create(user, 'k', body({ payment_flow: 'sheet' }));
    expect(createPaymentIntent).not.toHaveBeenCalled();
    expect(client!.createCheckoutSession).toHaveBeenCalled();
    expect(created.payment_sheet).toBeNull();
  });

  it('reuses the same payment when the buyer comes back to pay, and never adds a payment page to it', withKey(async () => {
    const getPaymentIntent = vi.fn().mockResolvedValue(intent());
    const createPaymentIntent = vi.fn();
    const waiting = order({ payment_intent_id: 'pi_1' });
    const { service, client } = build({ findByIdempotencyKey: vi.fn().mockResolvedValue(waiting) }, { getPaymentIntent, createPaymentIntent });
    const again = await service.create(user, 'k', body({ payment_flow: 'page' }));
    expect(getPaymentIntent).toHaveBeenCalledWith('pi_1');
    expect(createPaymentIntent).not.toHaveBeenCalled();
    expect(client!.createCheckoutSession).not.toHaveBeenCalled();
    expect(again.payment_sheet?.client_secret).toBe('pi_1_secret_x');
  }));

  it('marks the order paid when the payment succeeded for the exact total, and sends both emails', async () => {
    const getPaymentIntent = vi.fn().mockResolvedValue(intent({ status: 'succeeded', amount_received: 5686 }));
    const { service, repository, emails } = build({ markPaidByIntent: vi.fn().mockResolvedValue(true) }, { getPaymentIntent });
    await expect(service.syncPayment(order({ payment_intent_id: 'pi_1' }))).resolves.toBe('paid');
    expect(repository.markPaidByIntent).toHaveBeenCalledWith('o1', 'pi_1');
    expect(emails.send).toHaveBeenCalledWith('o1', 'paid');
    expect(emails.notifyTeam).toHaveBeenCalledWith('o1');
  });

  it('does not mark it paid when Stripe took a different amount', async () => {
    const getPaymentIntent = vi.fn().mockResolvedValue(intent({ status: 'succeeded', amount_received: 100 }));
    const { service, repository } = build({ markPaidByIntent: vi.fn() }, { getPaymentIntent });
    await expect(service.syncPayment(order({ payment_intent_id: 'pi_1' }))).resolves.toBeNull();
    expect(repository.markPaidByIntent).not.toHaveBeenCalled();
  });

  it('cancels an in-app payment not made within a day, but not one still being processed', async () => {
    const old = order({ payment_intent_id: 'pi_1', created_at: new Date(Date.now() - 25 * 60 * 60 * 1000) });
    const cancelPaymentIntent = vi.fn().mockResolvedValue(intent({ status: 'canceled' }));
    const stale = build({ markIntentExpired: vi.fn().mockResolvedValue(true) }, { getPaymentIntent: vi.fn().mockResolvedValue(intent()), cancelPaymentIntent });
    await expect(stale.service.syncPayment(old)).resolves.toBe('expired');
    expect(cancelPaymentIntent).toHaveBeenCalledWith('pi_1');
    expect(stale.repository.markIntentExpired).toHaveBeenCalledWith('o1', 'pi_1');

    const processing = build({ markIntentExpired: vi.fn() }, { getPaymentIntent: vi.fn().mockResolvedValue(intent({ status: 'processing' })), cancelPaymentIntent: vi.fn() });
    await expect(processing.service.syncPayment(old)).resolves.toBeNull();
    expect(processing.repository.markIntentExpired).not.toHaveBeenCalled();

    const fresh = build({ markIntentExpired: vi.fn() }, { getPaymentIntent: vi.fn().mockResolvedValue(intent()), cancelPaymentIntent: vi.fn() });
    await expect(fresh.service.syncPayment(order({ payment_intent_id: 'pi_1', created_at: new Date() }))).resolves.toBeNull();
    expect(fresh.repository.markIntentExpired).not.toHaveBeenCalled();
  });

  it("settles an in-app payment from Stripe's webhook, and leaves Stripe-page payments to their own event", async () => {
    const signed = (raw: Buffer) => {
      const t = Math.floor(Date.now() / 1000);
      return `t=${t},v1=${createHmac('sha256', SECRET).update(`${t}.${raw.toString()}`).digest('hex')}`;
    };
    const succeeded = (metadata: Record<string, string>) =>
      Buffer.from(JSON.stringify({ id: 'evt_1', type: 'payment_intent.succeeded', data: { object: intent({ status: 'succeeded', amount_received: 5686, metadata }) } }));
    const sheet = build({ markPaidByIntent: vi.fn().mockResolvedValue(true) });
    const raw = succeeded({ order_id: 'o1', flow: 'payment_sheet' });
    await sheet.service.handleStripeEvent(raw, signed(raw));
    expect(sheet.repository.markPaidByIntent).toHaveBeenCalledWith('o1', 'pi_1');

    const page = build({ markPaidByIntent: vi.fn() });
    const pageRaw = succeeded({ order_id: 'o1' });
    await page.service.handleStripeEvent(pageRaw, signed(pageRaw));
    expect(page.repository.markPaidByIntent).not.toHaveBeenCalled();
  });
});

describe('OrdersService.cancel (the customer cancels an unpaid order)', () => {
  const intent = (status: string) => ({ id: 'pi_1', object: 'payment_intent', status, amount: 5686, currency: 'usd', client_secret: 'pi_1_secret_x' });
  const inApp = order({ payment_intent_id: 'pi_1' });
  const cancelledRow = { ...inApp, status: 'cancelled', cancelled_at: new Date('2026-12-11T10:00:00Z') };

  it('stops the in-app payment with Stripe first, then cancels the order and returns it like GET /orders/:id', async () => {
    const findForUser = vi.fn().mockResolvedValueOnce(inApp).mockResolvedValueOnce(cancelledRow);
    const getPaymentIntent = vi.fn().mockResolvedValue(intent('requires_payment_method'));
    const cancelPaymentIntent = vi.fn().mockResolvedValue(intent('canceled'));
    const cancelByCustomer = vi.fn().mockResolvedValue(true);
    const { service, emails } = build({ findForUser, cancelByCustomer }, { getPaymentIntent, cancelPaymentIntent });
    const result = await service.cancel(user, 'o1');
    expect(cancelPaymentIntent).toHaveBeenCalledWith('pi_1');
    expect(cancelPaymentIntent.mock.invocationCallOrder[0]!).toBeLessThan(cancelByCustomer.mock.invocationCallOrder[0]!);
    expect(cancelByCustomer).toHaveBeenCalledWith('o1', 'u1');
    expect(emails.send).toHaveBeenCalledWith('o1', 'cancelled');
    expect(emails.send).not.toHaveBeenCalledWith('o1', 'paid');
    expect(result).toMatchObject({ id: 'o1', status: 'cancelled', cancelled_at: '2026-12-11T10:00:00.000Z', checkout_url: null, payment_sheet: null });
  });

  it('treats a payment Stripe already cancelled as fine', async () => {
    const cancelPaymentIntent = vi.fn();
    const { service, repository } = build(
      { findForUser: vi.fn().mockResolvedValue(inApp), cancelByCustomer: vi.fn().mockResolvedValue(true) },
      { getPaymentIntent: vi.fn().mockResolvedValue(intent('canceled')), cancelPaymentIntent },
    );
    await service.cancel(user, 'o1');
    expect(cancelPaymentIntent).not.toHaveBeenCalled();
    expect(repository.cancelByCustomer).toHaveBeenCalled();
  });

  it('does not cancel when Stripe says the payment succeeded, leaving it for the webhook', async () => {
    const cancelByCustomer = vi.fn();
    const cancelPaymentIntent = vi.fn();
    const { service } = build({ findForUser: vi.fn().mockResolvedValue(inApp), cancelByCustomer }, { getPaymentIntent: vi.fn().mockResolvedValue(intent('succeeded')), cancelPaymentIntent });
    await expect(service.cancel(user, 'o1')).rejects.toMatchObject({
      status: 409,
      response: { message: "This order is already paid, so it can't be cancelled here. Contact us for a refund." },
    });
    expect(cancelPaymentIntent).not.toHaveBeenCalled();
    expect(cancelByCustomer).not.toHaveBeenCalled();
  });

  it('rechecks when Stripe refuses the cancel because the payment just went through', async () => {
    const getPaymentIntent = vi.fn().mockResolvedValueOnce(intent('requires_payment_method')).mockResolvedValueOnce(intent('succeeded'));
    const cancelPaymentIntent = vi.fn().mockRejectedValue(new StripeError('You cannot cancel this PaymentIntent because it has a status of succeeded.', 400, 'payment_intent_unexpected_state'));
    const cancelByCustomer = vi.fn();
    const { service } = build({ findForUser: vi.fn().mockResolvedValue(inApp), cancelByCustomer }, { getPaymentIntent, cancelPaymentIntent });
    await expect(service.cancel(user, 'o1')).rejects.toMatchObject({ status: 409 });
    expect(cancelByCustomer).not.toHaveBeenCalled();
  });

  it('does not cancel while the payment is still being processed', async () => {
    const { service } = build({ findForUser: vi.fn().mockResolvedValue(inApp), cancelByCustomer: vi.fn() }, { getPaymentIntent: vi.fn().mockResolvedValue(intent('processing')), cancelPaymentIntent: vi.fn() });
    await expect(service.cancel(user, 'o1')).rejects.toMatchObject({ status: 409, response: { message: expect.stringContaining('still being processed') } });
  });

  it('answers 502 and keeps the order when Stripe cannot be reached', async () => {
    const cancelByCustomer = vi.fn();
    const { service } = build({ findForUser: vi.fn().mockResolvedValue(inApp), cancelByCustomer }, { getPaymentIntent: vi.fn().mockRejectedValue(new Error('timeout')) });
    await expect(service.cancel(user, 'o1')).rejects.toMatchObject({ status: 502 });
    expect(cancelByCustomer).not.toHaveBeenCalled();
  });

  it("closes Stripe's payment page for an order paying there, unless it was paid", async () => {
    const onPage = order({ payment_session_id: 'cs_1', payment_session_url: 'https://checkout.stripe.com/c/cs_1' });
    const expireCheckoutSession = vi.fn().mockResolvedValue({ id: 'cs_1', status: 'expired', payment_status: 'unpaid' });
    const open = build(
      { findForUser: vi.fn().mockResolvedValue(onPage), cancelByCustomer: vi.fn().mockResolvedValue(true) },
      { getCheckoutSession: vi.fn().mockResolvedValue({ id: 'cs_1', status: 'open', payment_status: 'unpaid' }), expireCheckoutSession },
    );
    await expect(open.service.cancel(user, 'o1')).resolves.toMatchObject({ checkout_url: null });
    expect(expireCheckoutSession).toHaveBeenCalledWith('cs_1');
    expect(open.repository.cancelByCustomer).toHaveBeenCalled();

    const paid = build(
      { findForUser: vi.fn().mockResolvedValue(onPage), cancelByCustomer: vi.fn() },
      { getCheckoutSession: vi.fn().mockResolvedValue({ id: 'cs_1', status: 'complete', payment_status: 'paid' }), expireCheckoutSession: vi.fn() },
    );
    await expect(paid.service.cancel(user, 'o1')).rejects.toMatchObject({ status: 409 });
    expect(paid.repository.cancelByCustomer).not.toHaveBeenCalled();
  });

  it('cancels an order with no payment started without asking Stripe, even with payments off', async () => {
    const { service, repository } = build({ findForUser: vi.fn().mockResolvedValue(order()), cancelByCustomer: vi.fn().mockResolvedValue(true) }, null);
    await expect(service.cancel(user, 'o1')).resolves.toMatchObject({ id: 'o1' });
    expect(repository.cancelByCustomer).toHaveBeenCalledWith('o1', 'u1');
  });

  it('answers 503 when the order has a Stripe payment but payments are off', async () => {
    const { service } = build({ findForUser: vi.fn().mockResolvedValue(inApp), cancelByCustomer: vi.fn() }, null);
    await expect(service.cancel(user, 'o1')).rejects.toMatchObject({ status: 503 });
  });

  it('refuses orders that are not waiting for payment, and other people\'s orders', async () => {
    const tryCancel = (status: string) =>
      build({ findForUser: vi.fn().mockResolvedValue(order({ status })), cancelByCustomer: vi.fn() }).service.cancel(user, 'o1');
    await expect(tryCancel('paid')).rejects.toMatchObject({ status: 409, response: { message: "This order is already paid, so it can't be cancelled here. Contact us for a refund." } });
    await expect(tryCancel('shipped')).rejects.toMatchObject({ status: 409, response: { message: expect.stringContaining('already paid') } });
    await expect(tryCancel('cancelled')).rejects.toMatchObject({ status: 409, response: { message: 'This order is already cancelled.' } });
    await expect(tryCancel('refunded')).rejects.toMatchObject({ status: 409 });
    await expect(build({ findForUser: vi.fn().mockResolvedValue(null) }).service.cancel(user, 'o1')).rejects.toMatchObject({ status: 404 });
  });

  it('answers 409 when a payment landed between the Stripe check and the update', async () => {
    const findForUser = vi.fn().mockResolvedValueOnce(order()).mockResolvedValueOnce(order({ status: 'paid' }));
    const { service, emails } = build({ findForUser, cancelByCustomer: vi.fn().mockResolvedValue(false) });
    await expect(service.cancel(user, 'o1')).rejects.toMatchObject({ status: 409, response: { message: expect.stringContaining('already paid') } });
    expect(emails.send).not.toHaveBeenCalled();
  });
});

describe('a payment that arrives for a cancelled order', () => {
  it('leaves the order cancelled, sends no "paid" email and alerts the team to refund it', async () => {
    const signed = (raw: Buffer) => {
      const t = Math.floor(Date.now() / 1000);
      return `t=${t},v1=${createHmac('sha256', SECRET).update(`${t}.${raw.toString()}`).digest('hex')}`;
    };
    const raw = Buffer.from(JSON.stringify({
      id: 'evt_1',
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_1', object: 'payment_intent', status: 'succeeded', amount: 5686, amount_received: 5686, currency: 'usd', metadata: { order_id: 'o1', flow: 'payment_sheet' } } },
    }));
    const alerts = { notify: vi.fn().mockResolvedValue(undefined) };
    const { service, emails } = build(
      { markPaidByIntent: vi.fn().mockResolvedValue(false), findOrderTotal: vi.fn().mockResolvedValue([{ total_amount: '56.86', currency_code: 'USD', status: 'cancelled' }]) },
      {},
      null,
      { alerts },
    );
    await expect(service.handleStripeEvent(raw, signed(raw))).resolves.toEqual({ received: true });
    expect(emails.send).not.toHaveBeenCalled();
    expect(emails.notifyTeam).not.toHaveBeenCalled();
    expect(alerts.notify).toHaveBeenCalledWith('paid-cancelled-order-o1', expect.stringContaining('cancelled order'), expect.any(Array));
  });
});

describe('payment sheet with saved cards (Stripe Customer)', () => {
  const intent = (over: Record<string, unknown> = {}) => ({
    id: 'pi_1', object: 'payment_intent', status: 'requires_payment_method', amount: 5686, currency: 'usd', client_secret: 'pi_1_secret_x', customer: 'cus_1', ...over,
  });
  const withKey = <T>(fn: () => Promise<T>) => async () => {
    settings.publishableKey = 'pk_test_abc123';
    try {
      await fn();
    } finally {
      settings.publishableKey = undefined;
    }
  };
  const customers = (over: Record<string, unknown> = {}) => ({
    forPaymentSheet: vi.fn().mockResolvedValue('cus_1'),
    sessionSecret: vi.fn().mockResolvedValue('cuss_secret_1'),
    ...over,
  });

  it('ties the payment to the buyer and hands the sheet their customer and session, keeping the old fields', withKey(async () => {
    const createPaymentIntent = vi.fn().mockResolvedValue(intent());
    const extra = { customers: customers() };
    const { service } = build({ setPaymentIntent: vi.fn().mockResolvedValue(true) }, { createPaymentIntent }, null, extra);
    const created = await service.create(user, 'k', body({ payment_flow: 'sheet' }));
    expect(extra.customers.forPaymentSheet).toHaveBeenCalledWith(user);
    expect(createPaymentIntent).toHaveBeenCalledWith(expect.objectContaining({ orderId: 'o1', amountCents: 5686, customerId: 'cus_1' }), 'clara-order-o1-sheet-cus_1');
    expect(extra.customers.sessionSecret).toHaveBeenCalledWith('cus_1');
    expect(created.payment_sheet).toEqual({
      client_secret: 'pi_1_secret_x',
      publishable_key: 'pk_test_abc123',
      customer_id: 'cus_1',
      customer_session_client_secret: 'cuss_secret_1',
    });
  }));

  it('still opens the sheet, without saved cards, when the customer session fails', withKey(async () => {
    const { service } = build(
      { setPaymentIntent: vi.fn().mockResolvedValue(true) },
      { createPaymentIntent: vi.fn().mockResolvedValue(intent()) },
      null,
      { customers: customers({ sessionSecret: vi.fn().mockResolvedValue(null) }) },
    );
    const created = await service.create(user, 'k', body({ payment_flow: 'sheet' }));
    expect(created.payment_sheet).toEqual({ client_secret: 'pi_1_secret_x', publishable_key: 'pk_test_abc123' });
  }));

  it('pays without the customer when Stripe refuses it (e.g. deleted in Stripe)', withKey(async () => {
    const createPaymentIntent = vi
      .fn()
      .mockRejectedValueOnce(new StripeError('No such customer', 400, 'resource_missing'))
      .mockResolvedValueOnce(intent({ customer: null }));
    const setPaymentIntentCustomer = vi.fn().mockRejectedValue(new StripeError('No such customer', 400));
    const { service } = build({ setPaymentIntent: vi.fn().mockResolvedValue(true) }, { createPaymentIntent, setPaymentIntentCustomer }, null, { customers: customers() });
    const created = await service.create(user, 'k', body({ payment_flow: 'sheet' }));
    expect(createPaymentIntent).toHaveBeenLastCalledWith(expect.not.objectContaining({ customerId: 'cus_1' }), 'clara-order-o1-sheet');
    expect(created.payment_sheet).toEqual({ client_secret: 'pi_1_secret_x', publishable_key: 'pk_test_abc123' });
  }));

  it('ties an older payment without a customer to the buyer when they come back to pay', withKey(async () => {
    const setPaymentIntentCustomer = vi.fn().mockResolvedValue(intent());
    const { service } = build(
      { findByIdempotencyKey: vi.fn().mockResolvedValue(order({ payment_intent_id: 'pi_1' })) },
      { getPaymentIntent: vi.fn().mockResolvedValue(intent({ customer: null })), setPaymentIntentCustomer },
      null,
      { customers: customers() },
    );
    const again = await service.create(user, 'k', body({ payment_flow: 'sheet' }));
    expect(setPaymentIntentCustomer).toHaveBeenCalledWith('pi_1', 'cus_1');
    expect(again.payment_sheet).toMatchObject({ customer_id: 'cus_1', customer_session_client_secret: 'cuss_secret_1' });
  }));

  it('works as before when there is no customer', withKey(async () => {
    const createPaymentIntent = vi.fn().mockResolvedValue(intent({ customer: null }));
    const { service } = build({ setPaymentIntent: vi.fn().mockResolvedValue(true) }, { createPaymentIntent }, null, { customers: customers({ forPaymentSheet: vi.fn().mockResolvedValue(null) }) });
    const created = await service.create(user, 'k', body({ payment_flow: 'sheet' }));
    expect(createPaymentIntent).toHaveBeenCalledWith({ orderId: 'o1', orderNumber: '100001', amountCents: 5686, currency: 'USD' }, 'clara-order-o1-sheet');
    expect(created.payment_sheet).toEqual({ client_secret: 'pi_1_secret_x', publishable_key: 'pk_test_abc123' });
  }));
});

describe('OrdersService.pay (My Orders on the website)', () => {
  const intent = (status: string) => ({ id: 'pi_1', object: 'payment_intent', status, amount: 5686, currency: 'usd', client_secret: 'pi_1_secret_x' });
  const waiting = order({ payment_intent_id: 'pi_1' });

  it('hands back the payment form of an order that still waits, without a new payment', async () => {
    const createPaymentIntent = vi.fn();
    const { service } = build({ findForUser: vi.fn().mockResolvedValue(waiting) }, { getPaymentIntent: vi.fn().mockResolvedValue(intent('requires_payment_method')), createPaymentIntent });
    Reflect.set(service, 'config', { get: (key: string) => (key === 'STRIPE_PUBLISHABLE_KEY' ? 'pk_test_1' : undefined) });
    await expect(service.pay(user, 'o1')).resolves.toMatchObject({ id: 'o1', payment_sheet: { client_secret: 'pi_1_secret_x', publishable_key: 'pk_test_1' } });
    expect(createPaymentIntent).not.toHaveBeenCalled();
  });

  it("answers 404 for someone else's order", async () => {
    const { service } = build({ findForUser: vi.fn().mockResolvedValue(null) }, {});
    await expect(service.pay(user, 'o1')).rejects.toMatchObject({ status: 404 });
  });

  it('gives nothing to pay for a cancelled order', async () => {
    const { service } = build({ findForUser: vi.fn().mockResolvedValue({ ...waiting, status: 'cancelled' }) }, {});
    await expect(service.pay(user, 'o1')).resolves.toMatchObject({ status: 'cancelled', payment_sheet: null, checkout_url: null });
  });
});

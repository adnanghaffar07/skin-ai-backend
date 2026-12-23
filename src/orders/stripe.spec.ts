import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { cardSetupSessionForm, checkoutSessionForm, customerForm, customerSessionForm, StripeClient, StripeError, verifyStripeSignature, setupIntentForm, paymentIntentForm } from './stripe.js';

const input = {
  orderId: 'o1',
  orderNumber: '100001',
  currency: 'USD',
  email: 'jane@example.com',
  lines: [
    { name: 'CeraVe Moisturizing Cream', unitCents: 1952, quantity: 2, imageUrl: 'https://img/cream.jpg' },
    { name: 'CeraVe Hydrating Toner', unitCents: 1182, quantity: 1, imageUrl: null },
  ],
  shippingCents: 600,
  shippingLabel: 'Express delivery',
  successUrl: 'https://api/success',
  cancelUrl: 'https://api/cancel',
  expiresAt: 1800000000,
};

const sign = (body: string, secret: string, t: number) =>
  `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

describe('checkoutSessionForm', () => {
  it('sends each item at Clara\'s price, then delivery as its own line', () => {
    const form = checkoutSessionForm(input);
    expect(form.get('mode')).toBe('payment');
    expect(form.get('client_reference_id')).toBe('o1');
    expect(form.get('line_items[0][price_data][unit_amount]')).toBe('1952');
    expect(form.get('line_items[0][quantity]')).toBe('2');
    expect(form.get('line_items[0][price_data][currency]')).toBe('usd');
    expect(form.get('line_items[0][price_data][product_data][images][0]')).toBe('https://img/cream.jpg');
    expect(form.has('line_items[1][price_data][product_data][images][0]')).toBe(false);
    expect(form.get('line_items[2][price_data][product_data][name]')).toBe('Express delivery');
    expect(form.get('line_items[2][price_data][unit_amount]')).toBe('600');
    expect(form.get('expires_at')).toBe('1800000000');
  });

  it('leaves free delivery out', () => {
    const form = checkoutSessionForm({ ...input, shippingCents: 0 });
    expect(form.has('line_items[2][quantity]')).toBe(false);
  });
});

describe('verifyStripeSignature', () => {
  const secret = 'whsec_test';
  const body = '{"id":"evt_1"}';
  const now = 1800000000;

  it('accepts a correctly signed, recent event', () => {
    expect(verifyStripeSignature(body, sign(body, secret, now), secret, now)).toBe(true);
  });

  it('rejects a wrong secret, a changed body, a missing header and an old event', () => {
    expect(verifyStripeSignature(body, sign(body, 'whsec_other', now), secret, now)).toBe(false);
    expect(verifyStripeSignature('{"id":"evt_2"}', sign(body, secret, now), secret, now)).toBe(false);
    expect(verifyStripeSignature(body, undefined, secret, now)).toBe(false);
    expect(verifyStripeSignature(body, sign(body, secret, now - 301), secret, now)).toBe(false);
  });
});

describe('StripeClient', () => {
  it('posts the session with the secret key and an idempotency key', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'cs_1', url: 'https://checkout.stripe.com/c/cs_1' }), { status: 200 }),
    );
    const session = await new StripeClient('sk_test_x', fetchFn).createCheckoutSession(input, 'clara-order-o1');
    expect(session).toEqual({ id: 'cs_1', url: 'https://checkout.stripe.com/c/cs_1' });
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer sk_test_x', 'Idempotency-Key': 'clara-order-o1' });
  });

  it('turns a Stripe error into a StripeError with its status', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Invalid API Key' } }), { status: 401 }),
    );
    await expect(new StripeClient('sk_test_bad', fetchFn).createCheckoutSession(input, 'k')).rejects.toEqual(
      new StripeError('Invalid API Key', 401),
    );
  });
});

describe('StripeClient.getCheckoutSession', () => {
  it('reads the session with the secret key', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'cs_1', status: 'complete', payment_status: 'paid' }), { status: 200 }));
    const session = await new StripeClient('sk_test_x', fetchFn as unknown as typeof fetch).getCheckoutSession('cs_1');
    expect(session).toMatchObject({ id: 'cs_1', payment_status: 'paid' });
    expect(fetchFn.mock.calls[0]![0]).toBe('https://api.stripe.com/v1/checkout/sessions/cs_1');
    expect(fetchFn.mock.calls[0]![1].headers).toEqual({ Authorization: 'Bearer sk_test_x' });
  });

  it('throws when Stripe refuses', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: 'No such session' } }), { status: 404 }));
    await expect(new StripeClient('sk_test_x', fetchFn as unknown as typeof fetch).getCheckoutSession('cs_x')).rejects.toMatchObject({ status: 404 });
  });
});

describe('paymentIntentForm', () => {
  it("asks for the order's exact total, keeps payment inside the app, and tags the order", () => {
    const form = paymentIntentForm({ orderId: 'o1', orderNumber: '100001', amountCents: 5686, currency: 'USD' });
    expect(form.get('amount')).toBe('5686');
    expect(form.get('currency')).toBe('usd');
    // Cards only: Link and other methods could take the buyer to a browser.
    expect(form.get('payment_method_types[0]')).toBe('card');
    expect([...form.keys()].some((key) => key.startsWith('automatic_payment_methods'))).toBe(false);
    expect(form.get('metadata[order_id]')).toBe('o1');
    expect(form.get('metadata[flow]')).toBe('payment_sheet');
  });
});

describe('saved cards (Stripe Customer)', () => {
  it('ties the PaymentIntent to the Customer only when there is one', () => {
    const base = { orderId: 'o1', orderNumber: '100001', amountCents: 5686, currency: 'USD' };
    expect(paymentIntentForm({ ...base, customerId: 'cus_1' }).get('customer')).toBe('cus_1');
    expect(paymentIntentForm(base).has('customer')).toBe(false);
    // Saving is the buyer's choice in the sheet, never forced on the payment.
    expect(paymentIntentForm({ ...base, customerId: 'cus_1' }).has('setup_future_usage')).toBe(false);
  });

  it('makes the Customer with email, name and the user id', () => {
    const form = customerForm({ userId: 'u1', email: 'jane@example.com', name: 'Jane' });
    expect(Object.fromEntries(form)).toEqual({ email: 'jane@example.com', name: 'Jane', 'metadata[user_id]': 'u1' });
    expect(customerForm({ userId: 'u1', email: null, name: null }).has('email')).toBe(false);
  });

  it("turns on save, remove and show-again in the mobile payment sheet, offering only cards saved to show again", () => {
    expect(Object.fromEntries(customerSessionForm('cus_1'))).toEqual({
      customer: 'cus_1',
      'components[mobile_payment_element][enabled]': 'true',
      'components[mobile_payment_element][features][payment_method_save]': 'enabled',
      'components[mobile_payment_element][features][payment_method_remove]': 'enabled',
      'components[mobile_payment_element][features][payment_method_redisplay]': 'enabled',
      'components[mobile_payment_element][features][payment_method_allow_redisplay_filters][0]': 'always',
    });
  });

  it('saves a card from Profile so that checkout offers it later', () => {
    const session = Object.fromEntries(cardSetupSessionForm('cus_1'));
    expect(session['components[mobile_payment_element][features][payment_method_save]']).toBe('disabled');
    expect(session['components[mobile_payment_element][features][payment_method_save_allow_redisplay_override]']).toBe('always');
    expect(Object.fromEntries(setupIntentForm('cus_1'))).toEqual({ customer: 'cus_1', 'payment_method_types[0]': 'card', usage: 'on_session', 'metadata[flow]': 'save_card' });
  });

  it('creates the Customer with an idempotency key and the session without one', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'cus_1', object: 'customer' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ object: 'customer_session', client_secret: 'cuss_secret', customer: 'cus_1' }), { status: 200 }));
    const client = new StripeClient('sk_test_x', fetchFn as unknown as typeof fetch);
    await expect(client.createCustomer({ userId: 'u1', email: null, name: null }, 'clara-customer-u1')).resolves.toMatchObject({ id: 'cus_1' });
    expect(fetchFn.mock.calls[0]![0]).toBe('https://api.stripe.com/v1/customers');
    expect(fetchFn.mock.calls[0]![1].headers).toMatchObject({ 'Idempotency-Key': 'clara-customer-u1' });
    await expect(client.createCustomerSession('cus_1')).resolves.toMatchObject({ client_secret: 'cuss_secret' });
    expect(fetchFn.mock.calls[1]![0]).toBe('https://api.stripe.com/v1/customer_sessions');
  });

  it("lists the Customer's cards, and passes on Stripe's error code", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ object: 'list', data: [{ id: 'pm_1', object: 'payment_method', customer: 'cus_1' }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'No such PaymentMethod', code: 'resource_missing' } }), { status: 404 }));
    const client = new StripeClient('sk_test_x', fetchFn as unknown as typeof fetch);
    await expect(client.listCards('cus_1')).resolves.toHaveLength(1);
    expect(fetchFn.mock.calls[0]![0]).toBe('https://api.stripe.com/v1/customers/cus_1/payment_methods?type=card&limit=100');
    expect(fetchFn.mock.calls[0]![1].method).toBe('GET');
    await expect(client.getPaymentMethod('pm_x')).rejects.toMatchObject({ status: 404, code: 'resource_missing' });
  });
});

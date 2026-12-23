import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The small part of Stripe that Clara uses, over plain HTTPS: create a Checkout Session (Stripe's own payment page)
 * and check that webhook events really come from Stripe. Card details never reach Clara.
 */

const STRIPE_API = 'https://api.stripe.com/v1';

/** The Nest token for the Stripe client; null while payments are off. */
export const STRIPE_CLIENT = Symbol('STRIPE_CLIENT');

export interface CheckoutLine {
  name: string;
  /** Unit price in cents. */
  unitCents: number;
  quantity: number;
  imageUrl?: string | null;
}

export interface CheckoutSessionInput {
  orderId: string;
  orderNumber: string;
  currency: string;
  email: string;
  lines: CheckoutLine[];
  /** Delivery fee in cents; left out when free. */
  shippingCents: number;
  shippingLabel: string;
  successUrl: string;
  cancelUrl: string;
  /** Unix seconds when the payment page stops working (Stripe allows 30 minutes to 24 hours). */
  expiresAt: number;
}

export interface CheckoutSession {
  id: string;
  url: string;
}

/** Stripe's form encoding (`line_items[0][price_data][currency]=usd`). Pure, so it can be tested. */
export function checkoutSessionForm(input: CheckoutSessionInput): URLSearchParams {
  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('client_reference_id', input.orderId);
  form.set('customer_email', input.email);
  form.set('success_url', input.successUrl);
  form.set('cancel_url', input.cancelUrl);
  form.set('expires_at', String(input.expiresAt));
  form.set('metadata[order_id]', input.orderId);
  form.set('metadata[order_number]', input.orderNumber);
  form.set('payment_intent_data[metadata][order_id]', input.orderId);
  form.set('payment_intent_data[description]', `Clara order #${input.orderNumber}`);
  const lines = input.shippingCents > 0
    ? [...input.lines, { name: input.shippingLabel, unitCents: input.shippingCents, quantity: 1 }]
    : input.lines;
  lines.forEach((line, i) => {
    form.set(`line_items[${i}][quantity]`, String(line.quantity));
    form.set(`line_items[${i}][price_data][currency]`, input.currency.toLowerCase());
    form.set(`line_items[${i}][price_data][unit_amount]`, String(line.unitCents));
    form.set(`line_items[${i}][price_data][product_data][name]`, line.name);
    if ('imageUrl' in line && line.imageUrl) {
      form.set(`line_items[${i}][price_data][product_data][images][0]`, line.imageUrl);
    }
  });
  return form;
}

export interface PaymentIntentInput {
  orderId: string;
  orderNumber: string;
  /** The order total in cents. */
  amountCents: number;
  currency: string;
  /** The buyer's Stripe Customer, so the payment sheet can offer and save their cards. */
  customerId?: string | null;
}

/** A PaymentIntent as Stripe returns it; `status` is e.g. requires_payment_method, processing, succeeded or canceled. */
export interface StripePaymentIntent {
  id: string;
  object: 'payment_intent';
  status: string;
  amount: number;
  amount_received?: number | null;
  currency: string;
  client_secret: string | null;
  customer?: string | null;
  metadata?: Record<string, string>;
}

/** A saved card as Stripe returns it (GET /v1/payment_methods/:id). */
export interface StripePaymentMethod {
  id: string;
  object: 'payment_method';
  customer: string | null;
  card?: { brand: string; last4: string; exp_month: number; exp_year: number } | null;
}

export interface CustomerInput {
  userId: string;
  email: string | null;
  name: string | null;
}

/** Stripe's form for a Customer. Pure, so it can be tested. */
export function customerForm(input: CustomerInput): URLSearchParams {
  const form = new URLSearchParams();
  if (input.email) {
    form.set('email', input.email);
  }
  if (input.name) {
    form.set('name', input.name);
  }
  form.set('metadata[user_id]', input.userId);
  return form;
}

/**
 * Stripe's form for a CustomerSession: lets the app's payment sheet show the buyer's saved cards, save a new one (when
 * the buyer ticks the box) and remove one. Only cards saved for showing again ("always") are offered. Pure, so it can be
 * tested.
 */
export function customerSessionForm(customerId: string): URLSearchParams {
  const form = new URLSearchParams();
  const sheet = 'components[mobile_payment_element]';
  form.set('customer', customerId);
  form.set(`${sheet}[enabled]`, 'true');
  form.set(`${sheet}[features][payment_method_save]`, 'enabled');
  form.set(`${sheet}[features][payment_method_remove]`, 'enabled');
  form.set(`${sheet}[features][payment_method_redisplay]`, 'enabled');
  form.set(`${sheet}[features][payment_method_allow_redisplay_filters][0]`, 'always');
  return form;
}

/**
 * The CustomerSession for saving a card from Profile, with no order. The sheet shows only the new card form, and the card
 * is saved as "always" so checkout offers it: without the override Stripe saves it as "limited" and checkout hides it.
 */
export function cardSetupSessionForm(customerId: string): URLSearchParams {
  const form = new URLSearchParams();
  const sheet = 'components[mobile_payment_element]';
  form.set('customer', customerId);
  form.set(`${sheet}[enabled]`, 'true');
  form.set(`${sheet}[features][payment_method_save]`, 'disabled');
  form.set(`${sheet}[features][payment_method_save_allow_redisplay_override]`, 'always');
  form.set(`${sheet}[features][payment_method_remove]`, 'disabled');
  form.set(`${sheet}[features][payment_method_redisplay]`, 'disabled');
  return form;
}

/** Stripe's form for a SetupIntent: saves a card for the buyer's own later checkouts, charging nothing. */
export function setupIntentForm(customerId: string): URLSearchParams {
  const form = new URLSearchParams();
  form.set('customer', customerId);
  form.set('payment_method_types[0]', 'card');
  // The person is always there when the card is used: Clara never charges a saved card by itself.
  form.set('usage', 'on_session');
  form.set('metadata[flow]', 'save_card');
  return form;
}

/** Stripe's form for a PaymentIntent. Pure, so it can be tested. */
export function paymentIntentForm(input: PaymentIntentInput): URLSearchParams {
  const form = new URLSearchParams();
  form.set('amount', String(input.amountCents));
  form.set('currency', input.currency.toLowerCase());
  // Cards only (Google Pay and Apple Pay pay by card, so they still show). Not Link or other methods: Link opens a
  // browser to sign in, and checkout must stay inside the app.
  form.set('payment_method_types[0]', 'card');
  form.set('description', `Clara order #${input.orderNumber}`);
  form.set('metadata[order_id]', input.orderId);
  form.set('metadata[order_number]', input.orderNumber);
  form.set('metadata[flow]', 'payment_sheet');
  if (input.customerId) {
    form.set('customer', input.customerId);
  }
  return form;
}

export class StripeError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Stripe's error code, e.g. resource_missing or payment_intent_unexpected_state. */
    readonly code?: string,
  ) {
    super(message);
  }
}

export class StripeClient {
  constructor(
    private readonly secretKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async createCheckoutSession(input: CheckoutSessionInput, idempotencyKey: string): Promise<CheckoutSession> {
    const response = await this.fetchFn(`${STRIPE_API}/checkout/sessions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        // Stripe returns the same session when the same order is sent twice.
        'Idempotency-Key': idempotencyKey,
      },
      body: checkoutSessionForm(input),
      signal: AbortSignal.timeout(15000),
    });
    const body = (await response.json().catch(() => ({}))) as { id?: string; url?: string; error?: { message?: string } };
    if (!response.ok || !body.id || !body.url) {
      throw new StripeError(body.error?.message ?? `Stripe returned ${response.status}`, response.status);
    }
    return { id: body.id, url: body.url };
  }

  /**
   * A PaymentIntent for the in-app payment sheet: the order's exact total, tagged with the order. The app gets only its
   * client secret, which can pay this one amount and nothing else. The same key returns the same intent.
   */
  async createPaymentIntent(input: PaymentIntentInput, idempotencyKey: string): Promise<StripePaymentIntent> {
    return this.intentCall('/payment_intents', paymentIntentForm(input), idempotencyKey);
  }

  /** Asks Stripe how a PaymentIntent stands (the safety net for a missing webhook, and to hand the app its secret again). */
  async getPaymentIntent(id: string): Promise<StripePaymentIntent> {
    return this.intentCall(`/payment_intents/${encodeURIComponent(id)}`);
  }

  /** Stops an unpaid PaymentIntent, so an abandoned order can no longer be paid. */
  async cancelPaymentIntent(id: string): Promise<StripePaymentIntent> {
    return this.intentCall(`/payment_intents/${encodeURIComponent(id)}/cancel`, new URLSearchParams(), `cancel-${id}`);
  }

  /** Ties the buyer's Stripe Customer to an unpaid PaymentIntent made before Clara used Customers. */
  async setPaymentIntentCustomer(id: string, customerId: string): Promise<StripePaymentIntent> {
    const form = new URLSearchParams();
    form.set('customer', customerId);
    return this.intentCall(`/payment_intents/${encodeURIComponent(id)}`, form);
  }

  private intentCall(path: string, body?: URLSearchParams, idempotencyKey?: string): Promise<StripePaymentIntent> {
    return this.call<StripePaymentIntent>(path, 'payment_intent', body, idempotencyKey);
  }

  /** Makes the Stripe Customer that holds a person's saved cards. The same key returns the same Customer. */
  createCustomer(input: CustomerInput, idempotencyKey: string): Promise<{ id: string; object: 'customer' }> {
    return this.call('/customers', 'customer', customerForm(input), idempotencyKey);
  }

  /** A short-lived secret that lets the app's payment sheet show, save and remove this Customer's cards. */
  createCustomerSession(customerId: string): Promise<{ object: 'customer_session'; client_secret: string; customer: string }> {
    return this.call('/customer_sessions', 'customer_session', customerSessionForm(customerId));
  }

  createCardSetupSession(customerId: string): Promise<{ object: 'customer_session'; client_secret: string; customer: string }> {
    return this.call('/customer_sessions', 'customer_session', cardSetupSessionForm(customerId));
  }

  createSetupIntent(customerId: string): Promise<{ id: string; object: 'setup_intent'; client_secret: string }> {
    return this.call('/setup_intents', 'setup_intent', setupIntentForm(customerId));
  }

  /** The Customer's saved cards (at most 100, newest first). */
  async listCards(customerId: string): Promise<StripePaymentMethod[]> {
    const list = await this.call<{ object: 'list'; data: StripePaymentMethod[] }>(
      `/customers/${encodeURIComponent(customerId)}/payment_methods?type=card&limit=100`,
      'list',
    );
    return list.data ?? [];
  }

  getPaymentMethod(id: string): Promise<StripePaymentMethod> {
    return this.call(`/payment_methods/${encodeURIComponent(id)}`, 'payment_method');
  }

  /** Removes a saved card from its Customer; it can no longer be used. */
  detachPaymentMethod(id: string): Promise<StripePaymentMethod> {
    return this.call(`/payment_methods/${encodeURIComponent(id)}/detach`, 'payment_method', new URLSearchParams());
  }

  /** Closes Stripe's payment page for an order that is cancelled, so it can no longer be paid. */
  async expireCheckoutSession(id: string): Promise<StripeSession> {
    return this.call<StripeSession>(`/checkout/sessions/${encodeURIComponent(id)}/expire`, 'checkout.session', new URLSearchParams());
  }

  /** One Stripe call: POST when there is a body, GET otherwise; the answer must be the expected kind of object. */
  private async call<T>(path: string, object: string, body?: URLSearchParams, idempotencyKey?: string): Promise<T> {
    const response = await this.fetchFn(`${STRIPE_API}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      ...(body ? { body } : {}),
      signal: AbortSignal.timeout(15000),
    });
    const result = (await response.json().catch(() => ({}))) as T & { object?: string; error?: { message?: string; code?: string } };
    if (!response.ok || result.object !== object) {
      throw new StripeError(result.error?.message ?? `Stripe returned ${response.status}`, response.status, result.error?.code);
    }
    return result;
  }

  /** Asks Stripe how a Checkout Session stands: the safety net for when a webhook does not arrive. */
  async getCheckoutSession(id: string): Promise<StripeSession> {
    const response = await this.fetchFn(`${STRIPE_API}/checkout/sessions/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${this.secretKey}` },
      signal: AbortSignal.timeout(10000),
    });
    const body = (await response.json().catch(() => ({}))) as StripeSession & { error?: { message?: string } };
    if (!response.ok || body.id !== id) {
      throw new StripeError(body.error?.message ?? `Stripe returned ${response.status}`, response.status);
    }
    return body;
  }
}

/**
 * Checks the `Stripe-Signature` header: HMAC-SHA256 of `${timestamp}.${raw body}` with the endpoint's signing secret,
 * and a timestamp within `toleranceSeconds` so an old event cannot be replayed.
 */
export function verifyStripeSignature(
  rawBody: Buffer | string,
  header: string | undefined,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300,
): boolean {
  if (!header) {
    return false;
  }
  const parts = header.split(',').map((part) => part.split('='));
  const timestamp = Number(parts.find(([key]) => key === 't')?.[1]);
  const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value ?? '');
  if (!Number.isFinite(timestamp) || signatures.length === 0 || Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return false;
  }
  const payload = `${timestamp}.${typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8')}`;
  const expected = Buffer.from(createHmac('sha256', secret).update(payload).digest('hex'), 'utf8');
  return signatures.some((signature) => {
    const given = Buffer.from(signature, 'utf8');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/** The events Clara acts on. */
export interface StripeEvent {
  id: string;
  type: string;
  data: {
    object: {
      id: string;
      client_reference_id?: string | null;
      payment_status?: string;
      payment_intent?: string | null;
      amount_total?: number | null;
      currency?: string | null;
      metadata?: Record<string, string>;
    };
  };
}

/** A Checkout Session as Stripe returns it; `status` is open, complete or expired. */
export type StripeSession = StripeEvent['data']['object'] & { status?: string | null };

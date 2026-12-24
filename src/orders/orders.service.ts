import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiRecommender } from '../ai/ai-recommender.js';
import { MARKUP_BP } from '../ai/ai.module.js';
import { ProductIntakeRepository } from '../ai/product-intake.repository.js';
import { AlertsService } from '../alerts/alerts.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ErrorCode } from '../common/filters/error-codes.js';
import { ApiException } from '../common/http/api.exception.js';
import { fromCents, toCents } from '../pricing/pricing.js';
import { UsersService } from '../users/users.service.js';
import {
  CardSetupDto,
  CreatedOrderDto,
  CreateOrderDto,
  OrderDto,
  OrderListDto,
  PaymentFlow,
  PaymentsConfigDto,
  SHIPPING_OPTIONS,
} from './dto/order.dto.js';
import { DELIVERY, deliveryCents, deliveryLabel, regionOf } from './delivery.js';
import { OrderEmailsService } from './order-emails.js';
import { OrderableProduct, OrderItemRow, OrderRow, OrdersRepository } from './orders.repository.js';
import { StripeCustomersService } from './stripe-customers.js';
import { STRIPE_CLIENT, StripeClient, StripeError, StripeEvent, StripePaymentIntent, StripeSession, verifyStripeSignature } from './stripe.js';

export { STRIPE_CLIENT };

/** How long Stripe's payment page stays open before an unpaid order is cancelled. */
const PAYMENT_WINDOW_SECONDS = 60 * 60;
/** An in-app payment not made within this time is cancelled with Stripe, and the order with it. */
const IN_APP_PAYMENT_WINDOW_MS = 24 * 60 * 60 * 1000;
/** PaymentIntent states in which money may still arrive, so the order is not cancelled. */
const INTENT_STILL_PAYING = ['processing', 'requires_capture'];
/** Shown when a customer tries to cancel an order that is already paid. */
const ALREADY_PAID = "This order is already paid, so it can't be cancelled here. Contact us for a refund.";
const STILL_PAYING = "Your payment is still being processed, so this order can't be cancelled right now. Please check again in a few minutes.";

/** Why an order in this status cannot be cancelled by the customer; null when it can (still waiting for payment). */
function cancelProblem(status: string): string | null {
  switch (status) {
    case 'pending_payment':
      return null;
    case 'cancelled':
      return 'This order is already cancelled.';
    case 'refunded':
      return "This order was refunded, so it can't be cancelled.";
    default:
      return ALREADY_PAID;
  }
}
/** At most this many waiting orders are checked with Stripe when someone opens their order list. */
const SYNC_ON_LIST = 5;
/** Shopify lets a store price be used for 10 minutes; an older one is checked again before charging. */
const PRICE_FRESH_MS = 10 * 60 * 1000;

/** What asking Stripe about a waiting order changed. */
export type PaymentSync = 'paid' | 'expired' | null;

const iso = (value: Date | null) => (value ? value.toISOString() : null);

/** The DTO classes are shapes for Swagger; the service builds plain objects. */
type Plain<T> = { [K in keyof T]: T[K] };

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly users: UsersService,
    private readonly repo: OrdersRepository,
    private readonly config: ConfigService,
    private readonly orderEmails: OrderEmailsService,
    @Optional() @Inject(STRIPE_CLIENT) private readonly stripe: StripeClient | null = null,
    // Explicit tokens: with "| null" types Nest cannot tell which provider to inject.
    @Optional() @Inject(AiRecommender) private readonly ai: AiRecommender | null = null,
    @Optional() @Inject(ProductIntakeRepository) private readonly intake: ProductIntakeRepository | null = null,
    @Optional() @Inject(MARKUP_BP) private readonly markupBp: number | null = null,
    @Optional() @Inject(StripeCustomersService) private readonly customers: StripeCustomersService | null = null,
    @Optional() @Inject(AlertsService) private readonly alerts: AlertsService | null = null,
  ) {}

  paymentsConfig(): PaymentsConfigDto {
    return {
      checkout_enabled: this.stripe !== null,
      provider: this.stripe ? 'stripe' : null,
      payment_sheet_enabled: this.paymentSheetEnabled,
      shipping_options: SHIPPING_OPTIONS.map((id) => ({
        id,
        region: DELIVERY[id].region,
        title: DELIVERY[id].title,
        eta: DELIVERY[id].eta,
        amount: fromCents(DELIVERY[id].feeCents),
        free_over: DELIVERY[id].freeOverCents === null ? null : fromCents(DELIVERY[id].freeOverCents!),
      })),
    };
  }

  /** Stripe's publishable key (pk_...), which the app's payment sheet needs. Without it the app uses Stripe's page. */
  private get publishableKey(): string | null {
    const key = this.config.get<string>('STRIPE_PUBLISHABLE_KEY')?.trim();
    return key && /^pk_(test|live)_\w+$/.test(key) ? key : null;
  }

  /** Everything the app needs to save a card from Profile, without an order. */
  async startCardSetup(user: AuthenticatedUser): Promise<CardSetupDto> {
    const publishableKey = this.publishableKey;
    if (!this.customers || !this.paymentSheetEnabled || !publishableKey) {
      throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.CHECKOUT_UNAVAILABLE, 'Cards cannot be saved yet.');
    }
    return { ...(await this.customers.startCardSetup(user)), publishable_key: publishableKey };
  }

  private get paymentSheetEnabled(): boolean {
    return this.stripe !== null && this.publishableKey !== null;
  }

  async create(user: AuthenticatedUser, idempotencyKey: string | undefined, body: CreateOrderDto): Promise<CreatedOrderDto> {
    if (!idempotencyKey || idempotencyKey.length > 64) {
      throw new ApiException(400, ErrorCode.VALIDATION_ERROR, 'Idempotency-Key header is required (max 64 characters).');
    }
    if (!this.stripe) {
      throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.CHECKOUT_UNAVAILABLE, 'Checkout is not available yet.');
    }
    // USA/Canada delivery and international delivery have their own options; the country decides which may be used.
    const country = body.shipping_country ?? 'US';
    if (DELIVERY[body.shipping_option].region !== regionOf(country)) {
      throw new ApiException(
        400,
        ErrorCode.VALIDATION_ERROR,
        regionOf(country) === 'domestic'
          ? 'For delivery in the USA or Canada, choose Standard, Express or Next day delivery.'
          : 'For delivery outside the USA and Canada, choose International standard or International fast delivery.',
      );
    }
    await this.users.getMe(user);
    const existing = await this.repo.findByIdempotencyKey(user.id, idempotencyKey);
    if (existing) {
      return this.withCheckout(user, existing, body.payment_flow);
    }

    // The same product twice becomes one line.
    const quantities = new Map<string, number>();
    for (const item of body.items) {
      quantities.set(item.product_id, Math.min(10, (quantities.get(item.product_id) ?? 0) + item.quantity));
    }
    let products = await this.repo.loadProducts([...quantities.keys()], body.market_code);
    // The price charged must be the store's price right now plus the markup.
    if (await this.confirmLivePrices(products, body.market_code)) {
      products = await this.repo.loadProducts([...quantities.keys()], body.market_code);
    }
    const byId = new Map(products.map((product) => [product.id, product]));
    // A product needs a price, and must not be out of stock at the store: an out-of-stock product can only be wishlisted
    // in the app (CEO, Dec 2026). Unknown stock (no store offer on record) counts as available.
    const unavailable = [...quantities.keys()].filter((id) => {
      const product = byId.get(id);
      return !product?.amount || !product.currency_code || product.in_stock === false;
    });
    if (unavailable.length > 0) {
      throw new ApiException(409, ErrorCode.PRODUCT_UNAVAILABLE, 'Some products in the cart are no longer available.', [
        { product_ids: unavailable },
      ]);
    }
    const currencies = new Set(products.map((product) => product.currency_code));
    if (currencies.size !== 1) {
      throw new ApiException(409, ErrorCode.PRODUCT_UNAVAILABLE, 'The cart mixes currencies.');
    }

    const items = [...quantities].map(([id, quantity]) => {
      const product = byId.get(id)!;
      const unit = toCents(product.amount!);
      return { product, quantity, unitCents: unit, lineCents: unit * quantity };
    });
    const subtotalCents = items.reduce((sum, item) => sum + item.lineCents, 0);
    const shippingCents = deliveryCents(body.shipping_option, subtotalCents);
    const saved = await this.repo.create({
      userId: user.id,
      idempotencyKey,
      market: body.market_code,
      currency: [...currencies][0]!,
      subtotal: fromCents(subtotalCents),
      shippingOption: body.shipping_option,
      shipping: fromCents(shippingCents),
      total: fromCents(subtotalCents + shippingCents),
      contactName: body.full_name,
      contactEmail: body.email,
      contactPhone: body.phone,
      shippingAddress: body.shipping_address,
      shippingCountry: country,
      deliveryNote: body.delivery_note || null,
      items: items.map((item) => ({
        product: item.product,
        quantity: item.quantity,
        unit: fromCents(item.unitCents),
        line: fromCents(item.lineCents),
      })),
    });
    const order = saved ?? (await this.repo.findByIdempotencyKey(user.id, idempotencyKey));
    if (!order) {
      throw new ApiException(409, ErrorCode.CONFLICT, 'Retry the request.');
    }
    return this.withCheckout(user, order, body.payment_flow);
  }

  async list(user: AuthenticatedUser): Promise<OrderListDto> {
    let orders = await this.repo.listForUser(user.id);
    // Orders still waiting for payment are checked with Stripe first, in case its webhook did not arrive.
    const waiting = orders.filter((order) => this.canSync(order)).slice(0, SYNC_ON_LIST);
    const changed = await Promise.all(waiting.map((order) => this.syncPayment(order)));
    if (changed.some(Boolean)) {
      orders = await this.repo.listForUser(user.id);
    }
    return { items: await this.present(orders) };
  }

  async get(user: AuthenticatedUser, orderId: string): Promise<CreatedOrderDto> {
    let order = await this.repo.findForUser(user.id, orderId);
    if (!order) {
      throw new ApiException(404, ErrorCode.NOT_FOUND, 'Order not found.');
    }
    // The app asks for the order when the buyer comes back from Stripe's page: check with Stripe if it is still waiting.
    if (await this.syncPayment(order)) {
      order = (await this.repo.findForUser(user.id, orderId)) ?? order;
    }
    const [presented] = await this.present([order]);
    return { ...presented!, checkout_url: order.status === 'pending_payment' ? order.payment_session_url : null, payment_sheet: null };
  }

  /** The payment form again for an order that still waits for payment (My Orders on the website). */
  async pay(user: AuthenticatedUser, orderId: string): Promise<CreatedOrderDto> {
    let order = await this.repo.findForUser(user.id, orderId);
    if (!order) {
      throw new ApiException(404, ErrorCode.NOT_FOUND, 'Order not found.');
    }
    if (await this.syncPayment(order)) {
      order = (await this.repo.findForUser(user.id, orderId)) ?? order;
    }
    return this.withCheckout(user, order, 'sheet');
  }

  /**
   * The customer cancels their own order before paying. Its Stripe payment (the in-app PaymentIntent, or Stripe's
   * payment page) is stopped first so it can no longer be paid; if Stripe says the money already arrived, the order is
   * left for the webhook (or the next check) to mark paid and the customer is told to contact us for a refund.
   */
  async cancel(user: AuthenticatedUser, orderId: string): Promise<CreatedOrderDto> {
    const order = await this.repo.findForUser(user.id, orderId);
    if (!order) {
      throw new ApiException(404, ErrorCode.NOT_FOUND, 'Order not found.');
    }
    const problem = cancelProblem(order.status);
    if (problem) {
      throw new ApiException(409, ErrorCode.CONFLICT, problem);
    }
    if (order.payment_session_id || order.payment_intent_id) {
      if (!this.stripe) {
        throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.CHECKOUT_UNAVAILABLE, 'Checkout is not available yet.');
      }
      try {
        if (order.payment_session_id) {
          await this.stopCheckoutSession(order.payment_session_id);
        } else {
          await this.stopPaymentIntent(order.payment_intent_id!);
        }
      } catch (error) {
        if (error instanceof ApiException) {
          throw error;
        }
        this.logger.error(`Stopping the Stripe payment for order ${order.id} failed: ${String(error)}`);
        throw new ApiException(
          HttpStatus.BAD_GATEWAY,
          ErrorCode.PAYMENT_PROVIDER_ERROR,
          "The order couldn't be cancelled because the payment service is not responding. Please try again in a moment.",
        );
      }
    }
    if (!(await this.repo.cancelByCustomer(order.id, user.id))) {
      // Something changed it meanwhile (a payment arrived, or a second tap cancelled it first).
      const latest = await this.repo.findForUser(user.id, order.id);
      throw new ApiException(409, ErrorCode.CONFLICT, cancelProblem(latest?.status ?? order.status) ?? 'Please try again.');
    }
    this.logger.log(`Order ${order.id} cancelled by the customer.`);
    // "Your order was cancelled ... nothing was charged". Awaited for the serverless function; it never throws.
    await this.orderEmails.send(order.id, 'cancelled');
    const cancelled = (await this.repo.findForUser(user.id, order.id)) ?? { ...order, status: 'cancelled', cancelled_at: new Date() };
    const [presented] = await this.present([cancelled]);
    return { ...presented!, checkout_url: null, payment_sheet: null };
  }

  /** Cancels the in-app PaymentIntent. Already cancelled is fine; succeeded or still processing stops the cancellation. */
  private async stopPaymentIntent(intentId: string): Promise<void> {
    let intent = await this.stripe!.getPaymentIntent(intentId);
    if (!['canceled', 'succeeded', ...INTENT_STILL_PAYING].includes(intent.status)) {
      try {
        intent = await this.stripe!.cancelPaymentIntent(intentId);
      } catch (error) {
        if (!(error instanceof StripeError) || error.status >= 500) {
          throw error;
        }
        // Refused because it changed meanwhile (e.g. it was just paid): see how it stands now.
        intent = await this.stripe!.getPaymentIntent(intentId);
      }
    }
    if (intent.status === 'canceled') {
      return;
    }
    throw new ApiException(409, ErrorCode.CONFLICT, intent.status === 'succeeded' ? ALREADY_PAID : STILL_PAYING);
  }

  /** Closes Stripe's payment page. Already expired is fine; paid (or a payment still settling) stops the cancellation. */
  private async stopCheckoutSession(sessionId: string): Promise<void> {
    let session = await this.stripe!.getCheckoutSession(sessionId);
    if (session.status === 'open') {
      try {
        session = await this.stripe!.expireCheckoutSession(sessionId);
      } catch (error) {
        if (!(error instanceof StripeError) || error.status >= 500) {
          throw error;
        }
        session = await this.stripe!.getCheckoutSession(sessionId);
      }
    }
    if (session.payment_status === 'paid') {
      throw new ApiException(409, ErrorCode.CONFLICT, ALREADY_PAID);
    }
    if (session.status === 'expired') {
      return;
    }
    throw new ApiException(409, ErrorCode.CONFLICT, STILL_PAYING);
  }

  /**
   * Stripe tells Clara a payment finished (or that the payment page expired). The signature is checked first, and the
   * amount Stripe charged must match the order total before the order counts as paid.
   */
  async handleStripeEvent(rawBody: Buffer | undefined, signature: string | undefined): Promise<{ received: true }> {
    const secret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!secret || !rawBody || !verifyStripeSignature(rawBody, signature, secret)) {
      throw new ApiException(400, ErrorCode.VALIDATION_ERROR, 'Invalid Stripe signature.');
    }
    let event: StripeEvent;
    try {
      event = JSON.parse(rawBody.toString('utf8')) as StripeEvent;
    } catch {
      throw new ApiException(400, ErrorCode.VALIDATION_ERROR, 'Invalid event body.');
    }
    const session = event.data?.object;
    const orderId = session?.client_reference_id ?? session?.metadata?.order_id;
    if (!session || !orderId) {
      return { received: true };
    }
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        await this.settlePaid(orderId, session, `Stripe ${event.id}`);
        break;
      }
      case 'payment_intent.succeeded': {
        // Only in-app payments are settled here; Stripe's page reports through checkout.session.completed.
        const intent = session as unknown as StripePaymentIntent;
        if (intent.metadata?.flow === 'payment_sheet') {
          await this.settleIntent(orderId, intent, `Stripe ${event.id}`);
        }
        break;
      }
      case 'checkout.session.expired':
        if (await this.repo.markPaymentExpired(orderId, session.id)) {
          this.logger.log(`Order ${orderId} cancelled: payment page expired.`);
        }
        break;
      default:
        break;
    }
    return { received: true };
  }

  /**
   * Rechecks store price and stock with the AI service (POST /v1/product-check) for products it found, just before an
   * order is placed. Saves what it learns, then stops the order when something sold out or Clara's price changed, so
   * the customer is never charged an old price. Returns true when prices were saved again (so they are reloaded).
   * When the check cannot be done, prices checked in the last 10 minutes are still used; older ones are not.
   */
  private async confirmLivePrices(products: OrderableProduct[], market: string): Promise<boolean> {
    const live = products.filter((product) => product.offer_source === 'ai' && product.retailer_external_id);
    if (live.length === 0 || !this.ai || !this.intake || this.markupBp === null) {
      return false;
    }
    let checks: Awaited<ReturnType<AiRecommender['checkProducts']>>;
    try {
      checks = await this.ai.checkProducts([...new Set(live.map((product) => product.retailer_external_id!))], market);
    } catch (error) {
      this.logger.warn(`Live price check failed: ${String(error)}`);
      checks = null;
    }
    if (!checks) {
      const fresh = (product: OrderableProduct) =>
        !!product.offer_checked_at && Date.now() - new Date(product.offer_checked_at).getTime() < PRICE_FRESH_MS;
      if (live.every(fresh)) {
        return false;
      }
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.PRICE_CHECK_FAILED,
        "We couldn't confirm today's prices with the store. Please try again in a minute.",
      );
    }
    const byExternalId = new Map(checks.map((check) => [check.external_id, check]));
    const soldOut: OrderableProduct[] = [];
    const changed: { product: OrderableProduct; amount: string }[] = [];
    for (const product of live) {
      const check = byExternalId.get(product.retailer_external_id!);
      const usable = check?.status === 'ok' && check.price && check.price.currency === product.currency_code;
      const storePrice = usable ? check.price! : { amount: product.store_amount ?? '0', currency: product.currency_code ?? '' };
      const amount = await this.intake.applyCheck(
        product.id,
        market,
        product.retailer_external_id!,
        { amount: storePrice.amount, currency: storePrice.currency, inStock: !!usable, url: check?.url ?? null },
        this.markupBp,
      );
      if (!usable) {
        soldOut.push(product);
      } else if (product.amount === null || toCents(amount) !== toCents(product.amount)) {
        changed.push({ product, amount });
      }
    }
    if (soldOut.length > 0) {
      throw new ApiException(
        409,
        ErrorCode.PRODUCT_UNAVAILABLE,
        `${soldOut.map((product) => product.name).join(' and ')} ${soldOut.length > 1 ? 'are' : 'is'} no longer available at the store. Remove ${soldOut.length > 1 ? 'them' : 'it'} from your cart to continue.`,
        [{ product_ids: soldOut.map((product) => product.id) }],
      );
    }
    if (changed.length > 0) {
      const money = (amount: string) => `${changed[0]!.product.currency_code === 'USD' ? '$' : ''}${amount}`;
      throw new ApiException(
        409,
        ErrorCode.PRICE_CHANGED,
        `The store changed its price: ${changed.map(({ product, amount }) => `${product.name} is now ${money(amount)}`).join(', ')}. Tap Place Order again to continue at the new price.`,
        [{ products: changed.map(({ product, amount }) => ({ product_id: product.id, amount })) }],
      );
    }
    return true;
  }

  /**
   * Rechecks store price and stock (POST /v1/product-check) for products someone is waiting for: the wishlist, when it
   * opens. An out-of-stock product can come back in stock or change price, and the daily job only rechecks products
   * shown as in stock, so this is how a wishlisted one comes back. What the store says is saved; a product the store
   * does not know right now ("not_found") is kept as it was, to try again later. When the store cannot be reached the
   * last known values are returned, with checked false.
   */
  async checkStock(productIds: string[], market: string): Promise<{ items: { product_id: string; in_stock: boolean | null; amount: string | null; currency_code: string | null }[]; checked: boolean }> {
    const ids = [...new Set(productIds)].slice(0, 50);
    if (ids.length === 0) {
      return { items: [], checked: true };
    }
    let products = await this.repo.loadProducts(ids, market);
    const live = products.filter((product) => product.offer_source === 'ai' && product.retailer_external_id);
    let checked = live.length === 0;
    if (live.length > 0 && this.ai && this.intake && this.markupBp !== null) {
      let checks: Awaited<ReturnType<AiRecommender['checkProducts']>> = null;
      try {
        checks = await this.ai.checkProducts([...new Set(live.map((product) => product.retailer_external_id!))], market);
      } catch (error) {
        this.logger.warn(`Stock check failed: ${String(error)}`);
      }
      if (checks) {
        checked = true;
        const byExternalId = new Map(checks.map((check) => [check.external_id, check]));
        let saved = false;
        for (const product of live) {
          const check = byExternalId.get(product.retailer_external_id!);
          if (!check || check.status === 'not_found') {
            continue;
          }
          const usable = check.status === 'ok' && check.price && check.price.currency === product.currency_code;
          const storePrice = usable ? check.price! : { amount: product.store_amount ?? '0', currency: product.currency_code ?? '' };
          if (!storePrice.currency) {
            continue;
          }
          await this.intake.applyCheck(
            product.id,
            market,
            product.retailer_external_id!,
            { amount: storePrice.amount, currency: storePrice.currency, inStock: !!usable, url: check.url ?? null },
            this.markupBp,
          );
          saved = true;
        }
        if (saved) {
          products = await this.repo.loadProducts(ids, market);
        }
      }
    }
    return {
      items: products.map((product) => ({ product_id: product.id, in_stock: product.in_stock, amount: product.amount, currency_code: product.currency_code })),
      checked,
    };
  }

  /**
   * The daily job: rechecks store price and stock for every product the AI found that Clara shows as in stock, so the
   * shop hides what can no longer be bought (sold out, or not in the store catalogue any more) before anyone adds it.
   */
  async refreshLiveOffers(limit = 200): Promise<{ checked: number; unavailable: number; repriced: number }> {
    if (!this.ai || !this.intake || this.markupBp === null) {
      return { checked: 0, unavailable: 0, repriced: 0 };
    }
    const offers = await this.repo.listLiveOffers(limit);
    let unavailable = 0;
    let repriced = 0;
    for (const market of new Set(offers.map((offer) => offer.market_code))) {
      const here = offers.filter((offer) => offer.market_code === market);
      const checks = await this.ai.checkProducts([...new Set(here.map((offer) => offer.external_id))], market);
      if (!checks) {
        continue;
      }
      const byId = new Map(checks.map((check) => [check.external_id, check]));
      for (const offer of here) {
        const check = byId.get(offer.external_id);
        const usable = check?.status === 'ok' && check.price && check.price.currency === offer.store_currency_code;
        await this.intake.applyCheck(
          offer.product_id,
          market,
          offer.external_id,
          usable
            ? { amount: check.price!.amount, currency: check.price!.currency, inStock: true, url: check.url }
            : { amount: offer.store_amount, currency: offer.store_currency_code, inStock: false, url: check?.url ?? null },
          this.markupBp,
        );
        if (!usable) {
          unavailable += 1;
        } else if (toCents(check.price!.amount) !== toCents(offer.store_amount)) {
          repriced += 1;
        }
      }
    }
    return { checked: offers.length, unavailable, repriced };
  }

  /**
   * The safety net for a missing webhook: asks Stripe how the order's payment page stands and records the result,
   * through the same checks as the webhook. Never throws; when Stripe cannot be reached the order is left as it was.
   */
  async syncPayment(order: OrderRow): Promise<PaymentSync> {
    if (!this.canSync(order)) {
      return null;
    }
    if (!order.payment_session_id) {
      return this.syncIntent(order);
    }
    try {
      const session = await this.stripe!.getCheckoutSession(order.payment_session_id);
      if (session.payment_status === 'paid') {
        return (await this.settlePaid(order.id, session, 'Stripe check')) ? 'paid' : null;
      }
      if (session.status === 'expired' && (await this.repo.markPaymentExpired(order.id, session.id))) {
        this.logger.log(`Order ${order.id} cancelled: payment page expired (Stripe check).`);
        return 'expired';
      }
    } catch (error) {
      this.logger.warn(`Stripe check for order ${order.id} failed: ${String(error)}`);
    }
    return null;
  }

  /** The daily job: every order still waiting for payment is checked with Stripe, for buyers who never reopen the app. */
  async syncPendingPayments(limit = 50): Promise<{ checked: number; paid: number; expired: number }> {
    const orders = await this.repo.listPendingPayments(limit);
    const results = [];
    for (const order of orders) {
      results.push(await this.syncPayment(order));
    }
    return {
      checked: orders.length,
      paid: results.filter((result) => result === 'paid').length,
      expired: results.filter((result) => result === 'expired').length,
    };
  }

  private canSync(order: OrderRow): boolean {
    return this.stripe !== null && order.status === 'pending_payment' && !!(order.payment_session_id || order.payment_intent_id);
  }

  /**
   * The same safety net for an in-app payment: paid when Stripe says the PaymentIntent succeeded. One not paid within a
   * day is cancelled with Stripe first (so it can no longer be paid) and then here.
   */
  private async syncIntent(order: OrderRow): Promise<PaymentSync> {
    try {
      const intent = await this.stripe!.getPaymentIntent(order.payment_intent_id!);
      if (intent.status === 'succeeded') {
        return (await this.settleIntent(order.id, intent, 'Stripe check')) ? 'paid' : null;
      }
      const stale = Date.now() - order.created_at.getTime() > IN_APP_PAYMENT_WINDOW_MS;
      if (stale && !INTENT_STILL_PAYING.includes(intent.status)) {
        if (intent.status !== 'canceled') {
          await this.stripe!.cancelPaymentIntent(intent.id);
        }
        if (await this.repo.markIntentExpired(order.id, intent.id)) {
          this.logger.log(`Order ${order.id} cancelled: not paid in the app within a day.`);
          return 'expired';
        }
      }
    } catch (error) {
      this.logger.warn(`Stripe check for order ${order.id} failed: ${String(error)}`);
    }
    return null;
  }

  /**
   * Marks an order paid once Stripe says it is, but only if Stripe charged exactly the order's total in its currency.
   * Shared by the webhook and the Stripe check, so both apply the same rules; the database ignores a second call.
   */
  private async settlePaid(orderId: string, session: StripeSession, source: string): Promise<boolean> {
    if (session.payment_status !== 'paid') {
      return false;
    }
    return this.settle(orderId, session.amount_total ?? null, session.currency ?? null, source, () =>
      this.repo.markPaid(orderId, session.id, session.payment_intent ?? null),
    );
  }

  /** The same for an in-app payment: the PaymentIntent must have succeeded and taken exactly the order's total. */
  private async settleIntent(orderId: string, intent: StripePaymentIntent, source: string): Promise<boolean> {
    if (intent.status !== 'succeeded') {
      return false;
    }
    return this.settle(orderId, intent.amount_received ?? intent.amount, intent.currency, source, () => this.repo.markPaidByIntent(orderId, intent.id));
  }

  private async settle(orderId: string, amountCents: number | null, currency: string | null, source: string, mark: () => Promise<boolean>): Promise<boolean> {
    const [order] = await this.repo.findOrderTotal(orderId);
    if (!order || amountCents !== toCents(order.total_amount) || currency?.toUpperCase() !== order.currency_code) {
      this.logger.error(`${source}: amount or currency does not match order ${orderId}; not marked paid.`);
      return false;
    }
    const paid = await mark();
    if (!paid && order.status === 'cancelled') {
      // Money arrived for an order that was cancelled (should not happen: its payment is stopped first). The order stays
      // cancelled, no "paid" email goes out, and the team is told to refund it in Stripe.
      this.logger.error(`${source}: payment received for cancelled order ${orderId}; left cancelled, refund it in Stripe.`);
      await this.alerts?.notify(`paid-cancelled-order-${orderId}`, 'Clara API: payment received for a cancelled order', [
        `Stripe reports a payment for order ${orderId}, which is cancelled. The order was left cancelled.`,
        'Refund the payment in the Stripe dashboard (or contact the customer).',
      ]);
      return false;
    }
    this.logger.log(paid ? `Order ${orderId} paid (${source}).` : `Order ${orderId}: payment already recorded.`);
    if (paid) {
      // Awaited so the serverless function does not stop before Resend answers; it never throws.
      await this.orderEmails.send(orderId, 'paid');
      // And the team: the order has to be bought from the store and shipped.
      await this.orderEmails.notifyTeam(orderId);
    }
    return paid;
  }

  /**
   * Payment inside the app: a PaymentIntent for the order's exact total, made once per order and reused when the buyer
   * comes back to pay. The app gets its client secret and Stripe's publishable key for the payment sheet.
   */
  private async withPaymentSheet(user: AuthenticatedUser, order: OrderRow): Promise<CreatedOrderDto> {
    try {
      // The buyer's Stripe Customer, for saved cards; without it the sheet still works, just without them.
      const customerId = this.customers ? await this.customers.forPaymentSheet(user) : null;
      let intent: StripePaymentIntent;
      if (order.payment_intent_id) {
        intent = await this.stripe!.getPaymentIntent(order.payment_intent_id);
      } else {
        intent = await this.createSheetIntent(order, customerId);
        // Two taps at once make the same intent (same key); if another one was tied first, use that one.
        if (!(await this.repo.setPaymentIntent(order.id, intent.id))) {
          const latest = await this.repo.adminFind(order.id);
          if (latest?.payment_intent_id && latest.payment_intent_id !== intent.id) {
            intent = await this.stripe!.getPaymentIntent(latest.payment_intent_id);
          }
        }
      }
      if (intent.status === 'succeeded') {
        // Already paid (the app missed the result): record it and hand back the paid order.
        await this.settleIntent(order.id, intent, 'Stripe check');
        const paid = (await this.repo.adminFind(order.id)) ?? order;
        const [presented] = await this.present([paid]);
        return { ...presented!, checkout_url: null, payment_sheet: null };
      }
      if (intent.status === 'canceled' || !intent.client_secret) {
        throw new ApiException(409, ErrorCode.CONFLICT, 'This order can no longer be paid. Please place the order again.');
      }
      const sheet: NonNullable<CreatedOrderDto['payment_sheet']> = { client_secret: intent.client_secret, publishable_key: this.publishableKey! };
      if (customerId) {
        Object.assign(sheet, await this.savedCardsFor(intent, customerId));
      }
      const [presented] = await this.present([order]);
      return { ...presented!, checkout_url: null, payment_sheet: sheet };
    } catch (error) {
      if (error instanceof ApiException) {
        throw error;
      }
      this.logger.error(`Stripe payment for order ${order.id} failed: ${String(error)}`);
      throw new ApiException(
        HttpStatus.BAD_GATEWAY,
        ErrorCode.PAYMENT_PROVIDER_ERROR,
        error instanceof StripeError && error.status < 500
          ? 'The payment could not be started. Please try again.'
          : 'The payment service is not responding. Please try again in a moment.',
      );
    }
  }

  /**
   * The order's PaymentIntent, tied to the buyer's Stripe Customer when there is one. If Stripe refuses the Customer
   * (e.g. it was deleted in Stripe), the payment is made without it rather than not at all. Each variant has its own
   * idempotency key, as Stripe refuses a key reused with different details.
   */
  private async createSheetIntent(order: OrderRow, customerId: string | null): Promise<StripePaymentIntent> {
    const input = { orderId: order.id, orderNumber: order.number, amountCents: toCents(order.total_amount), currency: order.currency_code };
    if (customerId) {
      try {
        return await this.stripe!.createPaymentIntent({ ...input, customerId }, `clara-order-${order.id}-sheet-${customerId}`);
      } catch (error) {
        if (!(error instanceof StripeError) || error.status >= 500) {
          throw error;
        }
        this.logger.warn(`PaymentIntent for order ${order.id} with customer ${customerId} refused, paying without saved cards: ${String(error)}`);
      }
    }
    return this.stripe!.createPaymentIntent(input, `clara-order-${order.id}-sheet`);
  }

  /**
   * What the sheet needs to show and save the buyer's cards: their Customer id and a CustomerSession secret. Only when
   * the PaymentIntent belongs to that Customer (an older intent without one is tied to it first). Empty when any of it
   * fails, so the sheet still opens, just without saved cards.
   */
  private async savedCardsFor(intent: StripePaymentIntent, customerId: string): Promise<{ customer_id?: string; customer_session_client_secret?: string }> {
    let owner = intent.customer ?? null;
    if (!owner) {
      try {
        owner = (await this.stripe!.setPaymentIntentCustomer(intent.id, customerId)).customer ?? null;
      } catch (error) {
        this.logger.warn(`Could not tie PaymentIntent ${intent.id} to customer ${customerId}: ${String(error)}`);
        return {};
      }
    }
    if (owner !== customerId) {
      return {};
    }
    const secret = await this.customers!.sessionSecret(customerId);
    return secret ? { customer_id: customerId, customer_session_client_secret: secret } : {};
  }

  /** Opens (or reopens) Stripe's payment page for an order that is still waiting for payment. */
  private async withCheckout(user: AuthenticatedUser, order: OrderRow, flow: PaymentFlow = 'page'): Promise<CreatedOrderDto> {
    // In the app when asked for and possible; an order that already has Stripe's page keeps it (one way to pay per order).
    if (
      (flow === 'sheet' || order.payment_intent_id) &&
      this.paymentSheetEnabled &&
      order.status === 'pending_payment' &&
      !order.payment_session_id
    ) {
      return this.withPaymentSheet(user, order);
    }
    let url = order.status === 'pending_payment' ? order.payment_session_url : null;
    // Never a payment page for an order that already has an in-app payment: one way to pay per order.
    if (order.status === 'pending_payment' && !order.payment_session_id && !order.payment_intent_id && this.stripe) {
      const [presented] = await this.present([order]);
      const base = this.config.get<string>('PUBLIC_BASE_URL');
      const back = (result: string) => `${base}/api/v1/payments/return?result=${result}&order=${order.id}`;
      try {
        const session = await this.stripe.createCheckoutSession(
          {
            orderId: order.id,
            orderNumber: order.number,
            currency: order.currency_code,
            email: order.contact_email,
            lines: presented!.items.map((item) => ({
              name: `${item.brand} ${item.name}`,
              unitCents: toCents(item.unit_amount),
              quantity: item.quantity,
              imageUrl: item.image_url,
            })),
            shippingCents: toCents(order.shipping_amount),
            shippingLabel: deliveryLabel(order.shipping_option),
            successUrl: back('success'),
            cancelUrl: back('cancelled'),
            expiresAt: Math.floor(Date.now() / 1000) + PAYMENT_WINDOW_SECONDS,
          },
          `clara-order-${order.id}`,
        );
        await this.repo.setPaymentSession(order.id, session.id, session.url);
        url = session.url;
      } catch (error) {
        this.logger.error(`Stripe session for order ${order.id} failed: ${String(error)}`);
        throw new ApiException(
          HttpStatus.BAD_GATEWAY,
          ErrorCode.PAYMENT_PROVIDER_ERROR,
          error instanceof StripeError && error.status < 500
            ? 'The payment page could not be opened. Please try again.'
            : 'The payment service is not responding. Please try again in a moment.',
        );
      }
    }
    const [presented] = await this.present([order]);
    return { ...presented!, checkout_url: url, payment_sheet: null };
  }

  private async present(orders: OrderRow[]): Promise<Plain<OrderDto>[]> {
    const items = await this.repo.itemsFor(orders.map((order) => order.id));
    const byOrder = new Map<string, OrderItemRow[]>();
    items.forEach((item) => byOrder.set(item.order_id, [...(byOrder.get(item.order_id) ?? []), item]));
    return orders.map((order) => ({
      id: order.id,
      number: order.number,
      status: order.status,
      currency_code: order.currency_code,
      subtotal_amount: order.subtotal_amount,
      shipping_option: order.shipping_option,
      shipping_amount: order.shipping_amount,
      total_amount: order.total_amount,
      full_name: order.contact_name,
      email: order.contact_email,
      phone: order.contact_phone,
      shipping_address: order.shipping_address,
      shipping_country: order.shipping_country ?? 'US',
      delivery_note: order.delivery_note,
      carrier: order.carrier,
      tracking_number: order.tracking_number,
      paid_at: iso(order.paid_at),
      ordered_from_store_at: iso(order.ordered_from_store_at),
      shipped_at: iso(order.shipped_at),
      delivered_at: iso(order.delivered_at),
      cancelled_at: iso(order.cancelled_at),
      created_at: order.created_at.toISOString(),
      items: (byOrder.get(order.id) ?? []).map((item) => ({
        product_id: item.product_id,
        name: item.product_name,
        brand: item.brand_name,
        image_url: item.image_url,
        quantity: item.quantity,
        unit_amount: item.unit_amount,
        line_amount: item.line_amount,
      })),
    }));
  }
}

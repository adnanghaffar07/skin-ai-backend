import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ErrorCode } from '../common/filters/error-codes.js';
import { ApiException } from '../common/http/api.exception.js';
import { OrdersRepository } from './orders.repository.js';
import { STRIPE_CLIENT, StripeClient, StripeError } from './stripe.js';

export interface SavedCard {
  id: string;
  brand: string;
  last4: string;
  exp_month: number;
  exp_year: number;
}

/**
 * Saved cards. Each person gets one Stripe Customer (its id is kept in user_profiles.stripe_customer_id); the cards
 * themselves stay with Stripe and never reach Clara. Needs the 20261211130000_stripe_customer_id migration.
 */
@Injectable()
export class StripeCustomersService {
  private readonly logger = new Logger(StripeCustomersService.name);

  constructor(
    private readonly repo: OrdersRepository,
    @Optional() @Inject(STRIPE_CLIENT) private readonly stripe: StripeClient | null = null,
  ) {}

  /** The person's Stripe Customer, made the first time it is needed. The idempotency key stops two at once making two. */
  async getOrCreate(user: AuthenticatedUser): Promise<string> {
    if (!this.stripe) {
      throw unavailable();
    }
    const row = await this.repo.findStripeCustomer(user.id);
    if (row?.stripe_customer_id) {
      return row.stripe_customer_id;
    }
    const customer = await this.stripe.createCustomer(
      { userId: user.id, email: row?.email ?? user.email, name: row?.display_name ?? user.displayName },
      `clara-customer-${user.id}`,
    );
    return this.repo.saveStripeCustomer(user.id, customer.id);
  }

  /** For the payment sheet: the Customer, or null when it cannot be had right now (the sheet then works without cards). */
  async forPaymentSheet(user: AuthenticatedUser): Promise<string | null> {
    try {
      return await this.getOrCreate(user);
    } catch (error) {
      this.logger.warn(`Stripe customer for user ${user.id} not available: ${String(error)}`);
      return null;
    }
  }

  /** The CustomerSession secret that lets the sheet show and save cards; null (logged) when Stripe refuses. */
  async sessionSecret(customerId: string): Promise<string | null> {
    try {
      return (await this.stripe!.createCustomerSession(customerId)).client_secret;
    } catch (error) {
      this.logger.warn(`Stripe customer session for ${customerId} failed: ${String(error)}`);
      return null;
    }
  }

  /** For saving a card with no order: a SetupIntent and the session Stripe's sheet needs. 503 while payments are off. */
  async startCardSetup(user: AuthenticatedUser): Promise<{ client_secret: string; customer_id: string; customer_session_client_secret: string }> {
    if (!this.stripe) {
      throw unavailable();
    }
    try {
      const customerId = await this.getOrCreate(user);
      const [intent, session] = await Promise.all([this.stripe.createSetupIntent(customerId), this.stripe.createCardSetupSession(customerId)]);
      return { client_secret: intent.client_secret, customer_id: customerId, customer_session_client_secret: session.client_secret };
    } catch (error) {
      throw providerError('The card form could not be opened', error, this.logger);
    }
  }

  /** The person's saved cards; empty when payments are off or they have never saved one. */
  async listCards(user: AuthenticatedUser): Promise<SavedCard[]> {
    if (!this.stripe) {
      return [];
    }
    const customerId = (await this.repo.findStripeCustomer(user.id))?.stripe_customer_id;
    if (!customerId) {
      return [];
    }
    try {
      const methods = await this.stripe.listCards(customerId);
      return methods
        .filter((method) => method.card)
        .map((method) => ({
          id: method.id,
          brand: method.card!.brand,
          last4: method.card!.last4,
          exp_month: method.card!.exp_month,
          exp_year: method.card!.exp_year,
        }));
    } catch (error) {
      if (error instanceof StripeError && error.status === 404) {
        // The Customer was deleted in Stripe: no saved cards.
        return [];
      }
      throw providerError('Your saved cards could not be loaded', error, this.logger);
    }
  }

  /** Removes one of the person's own saved cards; any other card (or one that does not exist) is "not found". */
  async removeCard(user: AuthenticatedUser, paymentMethodId: string): Promise<void> {
    if (!this.stripe) {
      throw unavailable();
    }
    const notFound = new ApiException(404, ErrorCode.NOT_FOUND, 'Card not found.');
    const customerId = (await this.repo.findStripeCustomer(user.id))?.stripe_customer_id;
    if (!customerId || !/^(pm|card)_\w+$/.test(paymentMethodId)) {
      throw notFound;
    }
    try {
      const method = await this.stripe.getPaymentMethod(paymentMethodId);
      if (method.customer !== customerId) {
        throw notFound;
      }
      await this.stripe.detachPaymentMethod(paymentMethodId);
    } catch (error) {
      if (error instanceof ApiException) {
        throw error;
      }
      if (error instanceof StripeError && error.status === 404) {
        throw notFound;
      }
      throw providerError('The card could not be removed', error, this.logger);
    }
  }
}

function unavailable(): ApiException {
  return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.CHECKOUT_UNAVAILABLE, 'Checkout is not available yet.');
}

function providerError(what: string, error: unknown, logger: Logger): ApiException {
  logger.error(`${what}: ${String(error)}`);
  return new ApiException(
    HttpStatus.BAD_GATEWAY,
    ErrorCode.PAYMENT_PROVIDER_ERROR,
    error instanceof StripeError && error.status < 500
      ? `${what}. Please try again.`
      : 'The payment service is not responding. Please try again in a moment.',
  );
}

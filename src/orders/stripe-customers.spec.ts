import { describe, expect, it, vi } from 'vitest';
import type { OrdersRepository } from './orders.repository.js';
import { StripeError, type StripeClient } from './stripe.js';
import { StripeCustomersService } from './stripe-customers.js';

const user = { id: 'u1', email: 'jane@example.com', displayName: 'Jane' };

function build(row: { email: string | null; display_name: string | null; stripe_customer_id: string | null } | null, stripe: Partial<StripeClient> | null = {}) {
  const repo = {
    findStripeCustomer: vi.fn().mockResolvedValue(row),
    saveStripeCustomer: vi.fn(async (_userId: string, id: string) => id),
  };
  const client = stripe
    ? {
        createCustomer: vi.fn().mockResolvedValue({ id: 'cus_new', object: 'customer' }),
        listCards: vi.fn().mockResolvedValue([]),
        getPaymentMethod: vi.fn(),
        detachPaymentMethod: vi.fn().mockResolvedValue({}),
        ...stripe,
      }
    : null;
  const service = new StripeCustomersService(repo as unknown as OrdersRepository, client as unknown as StripeClient | null);
  return { service, repo, client };
}

const card = (id: string, customer: string | null) => ({
  id,
  object: 'payment_method',
  customer,
  card: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2030, fingerprint: 'abc' },
});

describe('StripeCustomersService.getOrCreate', () => {
  it('reuses the Customer already saved for the person', async () => {
    const { service, client } = build({ email: 'jane@example.com', display_name: 'Jane', stripe_customer_id: 'cus_1' });
    await expect(service.getOrCreate(user)).resolves.toBe('cus_1');
    expect(client!.createCustomer).not.toHaveBeenCalled();
  });

  it('makes one with the profile email and name, an idempotency key per person, and keeps the first one saved', async () => {
    const { service, client, repo } = build({ email: 'profile@example.com', display_name: 'Jane Doe', stripe_customer_id: null });
    repo.saveStripeCustomer.mockResolvedValueOnce('cus_first');
    await expect(service.getOrCreate(user)).resolves.toBe('cus_first');
    expect(client!.createCustomer).toHaveBeenCalledWith({ userId: 'u1', email: 'profile@example.com', name: 'Jane Doe' }, 'clara-customer-u1');
    expect(repo.saveStripeCustomer).toHaveBeenCalledWith('u1', 'cus_new');
  });

  it('answers 503 while payments are off, and the payment sheet then goes without', async () => {
    const { service } = build(null, null);
    await expect(service.getOrCreate(user)).rejects.toMatchObject({ status: 503 });
    await expect(service.forPaymentSheet(user)).resolves.toBeNull();
  });
});

describe('StripeCustomersService.listCards', () => {
  it("returns the person's cards without anything else Stripe sends", async () => {
    const listCards = vi.fn().mockResolvedValue([card('pm_1', 'cus_1')]);
    const { service } = build({ email: null, display_name: null, stripe_customer_id: 'cus_1' }, { listCards });
    await expect(service.listCards(user)).resolves.toEqual([{ id: 'pm_1', brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2030 }]);
    expect(listCards).toHaveBeenCalledWith('cus_1');
  });

  it('is empty with no Customer yet, with payments off, or when the Customer was deleted in Stripe', async () => {
    const none = build({ email: null, display_name: null, stripe_customer_id: null });
    await expect(none.service.listCards(user)).resolves.toEqual([]);
    expect(none.client!.listCards).not.toHaveBeenCalled();
    await expect(build({ email: null, display_name: null, stripe_customer_id: 'cus_1' }, null).service.listCards(user)).resolves.toEqual([]);
    const gone = build({ email: null, display_name: null, stripe_customer_id: 'cus_1' }, { listCards: vi.fn().mockRejectedValue(new StripeError('No such customer', 404)) });
    await expect(gone.service.listCards(user)).resolves.toEqual([]);
  });

  it('answers 502 when Stripe fails', async () => {
    const { service } = build({ email: null, display_name: null, stripe_customer_id: 'cus_1' }, { listCards: vi.fn().mockRejectedValue(new StripeError('down', 500)) });
    await expect(service.listCards(user)).rejects.toMatchObject({ status: 502 });
  });
});

describe('StripeCustomersService.startCardSetup', () => {
  const mine = { email: null, display_name: null, stripe_customer_id: 'cus_1' };

  it("prepares saving a card on the person's own Customer", async () => {
    const createSetupIntent = vi.fn().mockResolvedValue({ client_secret: 'seti_secret' });
    const createCardSetupSession = vi.fn().mockResolvedValue({ client_secret: 'cuss_secret' });
    const { service } = build(mine, { createSetupIntent, createCardSetupSession });
    await expect(service.startCardSetup(user)).resolves.toEqual({ client_secret: 'seti_secret', customer_id: 'cus_1', customer_session_client_secret: 'cuss_secret' });
    expect(createSetupIntent).toHaveBeenCalledWith('cus_1');
    expect(createCardSetupSession).toHaveBeenCalledWith('cus_1');
  });

  it('answers 503 while payments are off and 502 when Stripe fails', async () => {
    await expect(build(mine, null).service.startCardSetup(user)).rejects.toMatchObject({ status: 503 });
    const down = vi.fn().mockRejectedValue(new StripeError('down', 500));
    await expect(build(mine, { createSetupIntent: down, createCardSetupSession: down }).service.startCardSetup(user)).rejects.toMatchObject({ status: 502 });
  });
});

describe('StripeCustomersService.removeCard', () => {
  const mine = { email: null, display_name: null, stripe_customer_id: 'cus_1' };

  it("removes one of the person's own cards", async () => {
    const { service, client } = build(mine, { getPaymentMethod: vi.fn().mockResolvedValue(card('pm_1', 'cus_1')) });
    await service.removeCard(user, 'pm_1');
    expect(client!.detachPaymentMethod).toHaveBeenCalledWith('pm_1');
  });

  it("answers 404 for someone else's card, an unknown card, or with no Customer, and removes nothing", async () => {
    const other = build(mine, { getPaymentMethod: vi.fn().mockResolvedValue(card('pm_2', 'cus_other')) });
    await expect(other.service.removeCard(user, 'pm_2')).rejects.toMatchObject({ status: 404 });
    expect(other.client!.detachPaymentMethod).not.toHaveBeenCalled();

    const unknown = build(mine, { getPaymentMethod: vi.fn().mockRejectedValue(new StripeError('No such PaymentMethod', 404, 'resource_missing')) });
    await expect(unknown.service.removeCard(user, 'pm_x')).rejects.toMatchObject({ status: 404 });

    const noCustomer = build({ ...mine, stripe_customer_id: null });
    await expect(noCustomer.service.removeCard(user, 'pm_1')).rejects.toMatchObject({ status: 404 });
    expect(noCustomer.client!.getPaymentMethod).not.toHaveBeenCalled();

    await expect(build(mine).service.removeCard(user, '../customers')).rejects.toMatchObject({ status: 404 });
  });

  it('answers 503 while payments are off', async () => {
    await expect(build(mine, null).service.removeCard(user, 'pm_1')).rejects.toMatchObject({ status: 503 });
  });
});

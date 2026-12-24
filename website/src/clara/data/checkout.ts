import type { ServerShippingOption } from '../api/endpoints';

/** The same ids as the Clara API; the fee here is only shown until the server's own prices arrive. */
export type ShippingOptionId = ServerShippingOption;

export type DeliveryRegion = 'domestic' | 'international';

type DeliveryOption = {
  id: ShippingOptionId;
  region: DeliveryRegion;
  title: string;
  eta: string;
  /** The price for the order, and the items total from which it is free (null: never free). */
  price: DeliveryPrice;
  estimate: string;
  shortEta: string;
};

export type DeliveryPrice = { fee: number; freeOver: number | null };

/**
 * Delivery (2 Dec 2026), set from what US and Canadian skincare stores charge (Sephora, Ulta, Dermstore, Paula's Choice,
 * Clinique, Shoppers Drug Mart, The Ordinary/DECIEM and others): a flat fee per order, free above an order amount.
 * - Inside the USA or Canada: Standard $5.99, free over $50, 3-7 business days; Express $12.95, 2-3 business days;
 *   Next day $24.95, 1 business day.
 * - Anywhere else: International standard $9.99, free over $75, 8-12 weeks; International fast $45, 1-2 weeks.
 * The server sends its own prices (the ones charged); these are only shown until they arrive.
 */
export const shippingOptions: DeliveryOption[] = [
  { id: 'standard', region: 'domestic', title: 'Standard Delivery', eta: '3–7 business days', price: { fee: 5.99, freeOver: 50 }, estimate: '3-7 business days', shortEta: '3 - 7 days' },
  { id: 'express', region: 'domestic', title: 'Express Delivery', eta: '2–3 business days', price: { fee: 12.95, freeOver: null }, estimate: '2-3 business days', shortEta: '2 - 3 days' },
  { id: 'next_day', region: 'domestic', title: 'Next Day Delivery', eta: 'Next business day', price: { fee: 24.95, freeOver: null }, estimate: 'Next business day', shortEta: '1 day' },
  { id: 'intl_standard', region: 'international', title: 'International Standard', eta: '8–12 weeks', price: { fee: 9.99, freeOver: 75 }, estimate: '8-12 weeks', shortEta: '8 - 12 weeks' },
  { id: 'intl_fast', region: 'international', title: 'International Fast', eta: '1–2 weeks', price: { fee: 45, freeOver: null }, estimate: '1-2 weeks', shortEta: '1 - 2 weeks' },
];

/** Countries with Clara's own (domestic) delivery. */
export const DOMESTIC_COUNTRIES = ['US', 'CA'];

/** Orders from before the country was asked for have none; they were all delivered in the US. */
export const regionOf = (country: string | undefined | null): DeliveryRegion =>
  !country || DOMESTIC_COUNTRIES.includes(country) ? 'domestic' : 'international';

/** The delivery options for a country: USA/Canada ones inside them, international ones everywhere else. */
export const optionsFor = (country: string | undefined) => shippingOptions.filter(option => option.region === regionOf(country));

export const deliveryOption = (id: string | undefined) => shippingOptions.find(option => option.id === id);

/** The delivery fee for an order whose items come to `subtotal`. Same rule as the server. */
export const deliveryFee = (price: DeliveryPrice, subtotal: number) => (price.freeOver !== null && subtotal >= price.freeOver ? 0 : price.fee);

function dollars(value: number) {
  return `$${Number.isInteger(value) ? value : value.toFixed(2)}`;
}

/** "Free on orders over $50" next to the delivery time; empty when the option is never free. */
export const priceRule = (price: DeliveryPrice) => (price.freeOver === null ? '' : `Free on orders over ${dollars(price.freeOver)}`);

/** `progress` is how much of the free delivery amount the cart has reached, 0 to 1. */
export type DeliveryPromo = { title: string; detail: string; saving: number; progress: number };

/**
 * The "free delivery" nudge for options that become free above an order amount: how much more to add, or that it is
 * unlocked. Null for options that are never free. `saving` is the fee the customer no longer pays.
 */
export function deliveryPromo(price: DeliveryPrice, subtotal: number): DeliveryPromo | null {
  if (price.freeOver === null || price.fee <= 0) {
    return null;
  }
  if (subtotal >= price.freeOver) {
    return { title: `You've unlocked free delivery and saved ${dollars(price.fee)}`, detail: 'Treat yourself to something extra, it ships free too!', saving: price.fee, progress: 1 };
  }
  const missing = Math.round((price.freeOver - subtotal) * 100) / 100;
  return { title: `You're only ${dollars(missing)} away from free delivery`, detail: `Add one more favorite and save ${dollars(price.fee)}.`, saving: 0, progress: subtotal / price.freeOver };
}

/** The server's price for an option when it sent one (newer servers), else the built-in one. */
export function deliveryPrice(id: ShippingOptionId, server?: { id: string; amount?: string; free_over?: string | null }[]): DeliveryPrice {
  const option = server?.find(item => item.id === id);
  const fee = Number(option?.amount);
  if (option && option.free_over !== undefined && Number.isFinite(fee)) {
    const freeOver = option.free_over === null ? null : Number(option.free_over);
    return { fee, freeOver: freeOver === null || Number.isFinite(freeOver) ? freeOver : null };
  }
  return deliveryOption(id)?.price ?? { fee: 0, freeOver: null };
}

export type PaymentChoiceId = 'card' | 'wallet' | 'cod';

/**
 * How the order is paid for. Both are paid on Stripe's secure page, which offers cards and Apple Pay or Google Pay.
 * Cash on delivery is not offered: Clara buys each item from the store only after the customer has paid.
 */
// Only the card choice for now: Stripe's payment sheet adds Google Pay by itself on phones that have it, and Apple Pay
// needs Clara's Apple Merchant ID connected to Stripe first. A "Wallet" choice would open the same card form.
export const paymentChoices: { id: PaymentChoiceId; label: string }[] = [{ id: 'card', label: 'Credit / Debit Card' }];


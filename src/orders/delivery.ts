import type { ShippingOption } from './dto/order.dto.js';

/**
 * Delivery (2 Dec 2026), set from what US and Canadian skincare stores charge (Sephora, Ulta, Dermstore, Paula's Choice,
 * Clinique, Shoppers Drug Mart, The Ordinary/DECIEM and others): a flat fee per order, free above an order amount.
 * Clara is based in the USA and Canada, so where the order goes decides the options:
 * - Inside the USA or Canada (domestic): Standard $5.99, free over $50, 3-7 business days; Express $12.95, 2-3 business
 *   days; Next day $24.95, 1 business day.
 * - Anywhere else (international): Standard $9.99, free over $75, 8-12 weeks (Clara buys in the US and ships orders
 *   together each week); Fast $45, 1-2 weeks.
 * The fee is set here, never by the app, and is the same in the app, on Stripe and in the emails. "Free over" compares
 * against the items' total (before delivery).
 */
export type DeliveryRegion = 'domestic' | 'international';

export const DOMESTIC_COUNTRIES = ['US', 'CA'];

export const DELIVERY: Record<ShippingOption, { region: DeliveryRegion; title: string; eta: string; feeCents: number; freeOverCents: number | null }> = {
  standard: { region: 'domestic', title: 'Standard delivery', eta: '3-7 business days', feeCents: 599, freeOverCents: 5000 },
  express: { region: 'domestic', title: 'Express delivery', eta: '2-3 business days', feeCents: 1295, freeOverCents: null },
  next_day: { region: 'domestic', title: 'Next day delivery', eta: 'Next business day', feeCents: 2495, freeOverCents: null },
  intl_standard: { region: 'international', title: 'International standard delivery', eta: '8-12 weeks', feeCents: 999, freeOverCents: 7500 },
  intl_fast: { region: 'international', title: 'International fast delivery', eta: '1-2 weeks', feeCents: 4500, freeOverCents: null },
};

/** Orders from before countries were asked for have none; they were all delivered in the US. */
export const regionOf = (country: string | null | undefined): DeliveryRegion =>
  !country || DOMESTIC_COUNTRIES.includes(country.toUpperCase()) ? 'domestic' : 'international';

/** The delivery fee for an order whose items come to `subtotalCents`: free from the option's "free over" amount. */
export function deliveryCents(option: ShippingOption, subtotalCents: number): number {
  const { feeCents, freeOverCents } = DELIVERY[option];
  return freeOverCents !== null && subtotalCents >= freeOverCents ? 0 : feeCents;
}

export const deliveryLabel = (option: string) => {
  const delivery = DELIVERY[option as ShippingOption];
  return delivery ? `${delivery.title} (${delivery.eta})` : 'Delivery';
};

/** "Pakistan" for "PK"; the code itself when the name is not known. */
export function countryName(code: string | null | undefined): string {
  if (!code) {
    return 'United States';
  }
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * International standard orders are bought and shipped together once a week: days 1-7, 8-14, 15-21 and 22 to the month's
 * end (dates in UTC, from when the order was paid). Every other order ships on its own straight away. Null when not paid.
 */
export function shippingBatch(option: string, paidAt: Date | null): string | null {
  if (!paidAt) {
    return null;
  }
  if (option !== 'intl_standard') {
    return option === 'intl_fast' ? 'Ship now (international fast)' : 'Ship now (USA/Canada)';
  }
  const day = paidAt.getUTCDate();
  const last = new Date(Date.UTC(paidAt.getUTCFullYear(), paidAt.getUTCMonth() + 1, 0)).getUTCDate();
  const start = day <= 7 ? 1 : day <= 14 ? 8 : day <= 21 ? 15 : 22;
  const end = start === 22 ? last : start + 6;
  return `${MONTHS[paidAt.getUTCMonth()]} ${start}-${end}, ${paidAt.getUTCFullYear()}`;
}

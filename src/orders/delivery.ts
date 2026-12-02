import type { ShippingOption } from './dto/order.dto.js';

/**
 * Delivery (2 Dec 2026). Clara is based in the USA and Canada, so where the order goes decides the options:
 * - Inside the USA or Canada (domestic): Standard 3-5 business days free, Express 1-2 business days $6, Next day $10.
 * - Anywhere else (international): Clara buys in the US and ships orders together, so Standard is 8-12 weeks
 *   ($5 for the first item, $3 for the second, free from the third) and Fast is 1-2 weeks ($40 for the whole order).
 * `perItemCents` is what each item adds: the 1st, the 2nd, and the last value for every item after that. The fee is set
 * here, never by the app, and is the same in the app, on Stripe and in the emails.
 */
export type DeliveryRegion = 'domestic' | 'international';

export const DOMESTIC_COUNTRIES = ['US', 'CA'];

export const DELIVERY: Record<ShippingOption, { region: DeliveryRegion; title: string; eta: string; perItemCents: number[] }> = {
  standard: { region: 'domestic', title: 'Standard delivery', eta: '3-5 business days', perItemCents: [0] },
  express: { region: 'domestic', title: 'Express delivery', eta: '1-2 business days', perItemCents: [600, 0] },
  next_day: { region: 'domestic', title: 'Next day delivery', eta: 'Next business day', perItemCents: [1000, 0] },
  intl_standard: { region: 'international', title: 'International standard delivery', eta: '8-12 weeks', perItemCents: [500, 300, 0] },
  intl_fast: { region: 'international', title: 'International fast delivery', eta: '1-2 weeks', perItemCents: [4000, 0] },
};

/** Orders from before countries were asked for have none; they were all delivered in the US. */
export const regionOf = (country: string | null | undefined): DeliveryRegion =>
  !country || DOMESTIC_COUNTRIES.includes(country.toUpperCase()) ? 'domestic' : 'international';

/** The delivery fee for an order of `itemCount` items (every unit counts, so 2 of the same product is 2 items). */
export function deliveryCents(option: ShippingOption, itemCount: number): number {
  const steps = DELIVERY[option].perItemCents;
  let total = 0;
  for (let item = 0; item < Math.max(itemCount, 1); item++) {
    total += steps[Math.min(item, steps.length - 1)]!;
  }
  return total;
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

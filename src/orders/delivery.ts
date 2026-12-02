import { ORDERABLE_SHIPPING_OPTIONS, ShippingOption } from './dto/order.dto.js';

/**
 * Delivery (December 2026 plan). Clara buys each item from a US store and ships orders together, so delivery is slow and cheap,
 * or fast and costly:
 * - Standard, 8-12 weeks: $5 for the first item, $3 for the second, free from the third.
 * - Fast, 1-2 weeks: $40 for the whole order.
 * The fee is set here, never by the app, and is the same in the app, on Stripe and in the emails.
 */
export const DELIVERY: Record<ShippingOption, { title: string; eta: string; perItemCents: number[] }> = {
  standard: { title: 'Standard delivery', eta: '8-12 weeks', perItemCents: [500, 300, 0] },
  express: { title: 'Fast delivery', eta: '1-2 weeks', perItemCents: [4000, 0] },
  // Old orders only: no longer offered.
  next_day: { title: 'Next day delivery', eta: 'Next business day', perItemCents: [1000, 0] },
};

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

export const orderableDelivery = ORDERABLE_SHIPPING_OPTIONS;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Standard orders are bought and shipped together once a week: days 1-7, 8-14, 15-21 and 22 to the month's end (dates in
 * UTC, from when the order was paid). Fast orders do not wait for a batch. Null for an order that is not paid.
 */
export function shippingBatch(option: string, paidAt: Date | null): string | null {
  if (!paidAt) {
    return null;
  }
  if (option !== 'standard') {
    return 'Ship now (fast delivery)';
  }
  const day = paidAt.getUTCDate();
  const last = new Date(Date.UTC(paidAt.getUTCFullYear(), paidAt.getUTCMonth() + 1, 0)).getUTCDate();
  const start = day <= 7 ? 1 : day <= 14 ? 8 : day <= 21 ? 15 : 22;
  const end = start === 22 ? last : start + 6;
  return `${MONTHS[paidAt.getUTCMonth()]} ${start}-${end}, ${paidAt.getUTCFullYear()}`;
}

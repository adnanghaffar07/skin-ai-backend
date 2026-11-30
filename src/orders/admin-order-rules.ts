/**
 * Which status changes the team may make, and what each one needs. Pure, so it can be tested.
 * ordered_from_store stays a status so older orders keep working, but nothing moves an order into it any more.
 * Moving back (shipped or delivered to paid, delivered to shipped) is for correcting a step marked by mistake.
 *
 * A paid order is never just "cancelled": the customer's money has to go back, so the team refunds it in Stripe and
 * then marks it refunded. Only an order that was never paid can be cancelled.
 */

export const ORDER_STATUSES = [
  'pending_payment',
  'paid',
  'ordered_from_store',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ADMIN_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ['cancelled'],
  // A confirmed order can go to any later step (the team does not record a separate "bought from the store" step), and
  // a step marked by mistake can be undone by moving back. A refund is final: the money has gone back.
  paid: ['shipped', 'delivered', 'refunded'],
  ordered_from_store: ['shipped', 'delivered', 'refunded'],
  shipped: ['delivered', 'paid', 'refunded'],
  delivered: ['shipped', 'paid', 'refunded'],
  cancelled: [],
  refunded: [],
};

export interface StatusChange {
  to: OrderStatus;
  carrier?: string;
  trackingNumber?: string;
  note?: string;
}

/** Tracking the order already has, so moving back to shipped does not ask for it again. */
export interface CurrentTracking {
  carrier?: string | null;
  trackingNumber?: string | null;
}

/** Null when the change is allowed, otherwise the reason it is not. */
export function statusChangeProblem(from: OrderStatus, change: StatusChange, current: CurrentTracking = {}): string | null {
  if (!ADMIN_TRANSITIONS[from].includes(change.to)) {
    const allowed = ADMIN_TRANSITIONS[from];
    return allowed.length
      ? `An order that is ${from} can only become ${allowed.join(' or ')}.`
      : `An order that is ${from} can no longer change.`;
  }
  const carrier = change.carrier?.trim() || current.carrier?.trim();
  const tracking = change.trackingNumber?.trim() || current.trackingNumber?.trim();
  if (change.to === 'shipped' && (!carrier || !tracking)) {
    return 'Add the carrier and tracking number when marking an order shipped.';
  }
  if ((change.to === 'refunded' || change.to === 'cancelled') && !change.note?.trim()) {
    return `Add a note saying why the order is ${change.to}.`;
  }
  return null;
}

/**
 * Moving an order back undoes the later steps: their dates are cleared, and going back to paid also clears the tracking
 * (it was entered for a shipment that has not happened).
 */
export const CLEARED_ON_MOVE_BACK: Partial<Record<OrderStatus, readonly string[]>> = {
  paid: ['ordered_from_store_at', 'shipped_at', 'delivered_at', 'carrier', 'tracking_number'],
  shipped: ['delivered_at'],
};

/** The timestamp column each status sets. */
export const STATUS_TIMESTAMP: Partial<Record<OrderStatus, string>> = {
  ordered_from_store: 'ordered_from_store_at',
  shipped: 'shipped_at',
  delivered: 'delivered_at',
  cancelled: 'cancelled_at',
  refunded: 'refunded_at',
};

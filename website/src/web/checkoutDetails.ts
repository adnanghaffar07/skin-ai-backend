import type { ShippingOptionId } from '@/clara/data/checkout';

/** What the checkout form hands to the review step (the app passes these as navigation params). */
export type CheckoutDetails = {
  shipping: ShippingOptionId;
  country: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  note?: string;
  payment: 'card';
  /** A saved card's id to pay with, or 'new' to enter a card in the payment sheet. */
  cardId?: string;
  /** What the review step calls it, e.g. "Visa ending 4242". */
  cardLabel?: string;
};

const KEY = 'clara.checkoutDetails';

/** Kept for this tab only, so a reload of the review page keeps the details but nothing outlives the visit. */
export const saveCheckoutDetails = (details: CheckoutDetails) => sessionStorage.setItem(KEY, JSON.stringify(details));
export const readCheckoutDetails = (): CheckoutDetails | null => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
};
export const clearCheckoutDetails = () => sessionStorage.removeItem(KEY);

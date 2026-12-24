import type { SavedAddress } from '../api/endpoints';
/**
 * What the person typed on the checkout form, kept in memory while the app is open, so going back to the cart (to remove
 * a product, say) and on to checkout again does not empty the form (QA). It is never written to the phone's storage, and
 * it is cleared once an order is placed and on sign-out.
 */
export type CheckoutDraft = {
  street: string;
  unit: string;
  city: string;
  postal: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  phoneCountry: string;
  phoneCountryChosen: boolean;
  region: string;
  shipping: string;
  note: string;
  /** The saved address chosen, if any. */
  addressId: string;
  /** An address used for this order without saving it. */
  once: SavedAddress | null;
  /** The account the details were typed for: another account starts with an empty form. */
  owner: string;
};

let draft: CheckoutDraft | null = null;

export const readCheckoutDraft = (owner: string): CheckoutDraft | null => (draft && draft.owner === owner ? draft : null);

export const saveCheckoutDraft = (next: CheckoutDraft) => {
  draft = next;
};

export const clearCheckoutDraft = () => {
  draft = null;
};

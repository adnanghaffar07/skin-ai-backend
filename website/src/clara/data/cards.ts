import type { SavedCard } from '../api/endpoints';

// Stripe's server and its in-app library spell the brands differently ("amex" and "AmericanExpress").
const BRAND_NAMES: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  americanexpress: 'American Express',
  discover: 'Discover',
  jcb: 'JCB',
  diners: 'Diners Club',
  dinersclub: 'Diners Club',
  unionpay: 'UnionPay',
};

export const brandName = (brand: string | null | undefined) => BRAND_NAMES[(brand ?? '').toLowerCase()] ?? 'Card';

/** "Visa ending 4242" */
export const cardName = (card: { brand?: string | null; last4?: string | null }) => `${brandName(card.brand)} ending ${card.last4}`;

/** "04/30" */
export const cardExpiry = (card: SavedCard) => `${String(card.exp_month).padStart(2, '0')}/${String(card.exp_year).slice(-2)}`;

/** A card works until the end of the month printed on it. */
export const isExpired = (card: SavedCard, now = new Date()) =>
  card.exp_year < now.getFullYear() || (card.exp_year === now.getFullYear() && card.exp_month < now.getMonth() + 1);

/** The card checkout starts with: the newest saved one that still works, or none. The list comes newest first. */
export const defaultCard = (cards: SavedCard[], now = new Date()) => cards.find(card => !isExpired(card, now)) ?? null;

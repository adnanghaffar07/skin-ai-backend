/**
 * Card checks for the local preview's payment sheet. It accepts only Stripe's published test card numbers
 * (https://docs.stripe.com/testing) and answers the way Stripe does for them; nothing else is taken, and the full
 * number and security code are never kept.
 */
export type CardBrand = 'visa' | 'mastercard' | 'amex' | 'discover' | 'diners' | 'jcb' | 'unionpay';

const SUCCEEDS: Record<string, CardBrand> = {
  '4242424242424242': 'visa',
  '4000056655665556': 'visa',
  '5555555555554444': 'mastercard',
  '2223003122003222': 'mastercard',
  '5200828282828210': 'mastercard',
  '378282246310005': 'amex',
  '371449635398431': 'amex',
  '6011111111111117': 'discover',
  '3056930009020004': 'diners',
  '3566002020360505': 'jcb',
  '6200000000000005': 'unionpay',
};
const DECLINES: Record<string, string> = {
  '4000000000000002': 'Your card was declined.',
  '4000000000009995': 'Your card has insufficient funds.',
  '4000000000009987': 'Your card was declined.',
  '4000000000000069': 'Your card has expired.',
  '4000000000000127': 'Your card’s security code is incorrect.',
  '4000000000000119': 'An error occurred while processing your card. Try again in a little bit.',
};

export const digitsOf = (value: string) => value.replace(/\D/g, '');

/** 4242 4242 4242 4242, or 3782 822463 10005 for American Express. */
export function formatCardNumber(value: string) {
  const digits = digitsOf(value).slice(0, 16);
  if (/^3[47]/.test(digits)) return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)].filter(Boolean).join(' ');
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatExpiry(value: string) {
  const digits = digitsOf(value).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)} / ${digits.slice(2)}` : digits;
}

function luhn(digits: string) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
}

export type CardCheck =
  | { ok: true; card: { brand: CardBrand; last4: string; exp_month: number; exp_year: number } }
  | { ok: false; field: 'number' | 'expiry' | 'cvc' | 'card'; message: string };

/** Checks the form as Stripe would, then answers as Stripe does for the test number given. */
export function checkTestCard(number: string, expiry: string, cvc: string, today = new Date()): CardCheck {
  const digits = digitsOf(number);
  if (digits.length < 13 || !luhn(digits)) return { ok: false, field: 'number', message: 'Your card number is incomplete or invalid.' };
  const [mm, yy] = [digitsOf(expiry).slice(0, 2), digitsOf(expiry).slice(2, 4)];
  const month = Number(mm);
  const year = 2000 + Number(yy);
  if (mm.length < 2 || yy.length < 2 || month < 1 || month > 12) return { ok: false, field: 'expiry', message: 'Your card’s expiry date is incomplete.' };
  if (year < today.getFullYear() || (year === today.getFullYear() && month < today.getMonth() + 1)) return { ok: false, field: 'expiry', message: 'Your card’s expiry year is in the past.' };
  const amex = /^3[47]/.test(digits);
  if (digitsOf(cvc).length !== (amex ? 4 : 3)) return { ok: false, field: 'cvc', message: 'Your card’s security code is incomplete.' };
  if (DECLINES[digits]) return { ok: false, field: 'card', message: DECLINES[digits] };
  const brand = SUCCEEDS[digits];
  if (!brand) return { ok: false, field: 'number', message: 'Local preview: use a Stripe test card, such as 4242 4242 4242 4242.' };
  return { ok: true, card: { brand, last4: digits.slice(-4), exp_month: month, exp_year: year } };
}

// Self-check for the preview's test cards: run with `npx tsx src/web/ui/payment/testCards.check.ts`.
import assert from 'node:assert/strict';
import { checkTestCard, formatCardNumber } from './testCards';

const today = new Date(2026, 11, 17);
assert.deepEqual(checkTestCard('4242 4242 4242 4242', '12 / 28', '123', today), { ok: true, card: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2028 } });
assert.equal(checkTestCard('4000 0000 0000 0002', '12 / 28', '123', today).ok, false);
assert.equal(checkTestCard('4111 1111 1111 1111', '12 / 28', '123', today).ok, false); // valid number, not a Stripe test card
assert.equal(checkTestCard('4242 4242 4242 4241', '12 / 28', '123', today).ok, false); // fails the Luhn check
assert.equal(checkTestCard('4242 4242 4242 4242', '11 / 26', '123', today).ok, false); // expired
assert.equal(checkTestCard('3782 822463 10005', '12 / 28', '123', today).ok, false); // Amex needs 4 digits
assert.equal(formatCardNumber('378282246310005'), '3782 822463 10005');
console.log('test cards: ok');

import { DEMO_HISTORY } from './demoScan';
import { createOrder, DEMO_EMAIL, DEMO_PASSWORD, demoShopPicks, load, newAccount, PRODUCTS, save } from './index';

export type DemoState = 'empty' | 'normal' | 'heavy';

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const LONG_NAME = 'Alexandria Catherine Montgomery-Featherstonehaugh';
const LONG_NOTE = 'Skin felt tight after a long flight, then calmed down once I went back to the gentle cleanser, the ceramide cream and a thicker layer of sunscreen in the morning. '.repeat(3).trim();

/**
 * Design checks only: gives the demo account no data, its normal data or a lot of it (long names, many items), so every
 * screen can be looked at in each state. Used by /design-system/; does nothing in a production build.
 */
export function setDemoState(state: DemoState) {
  if (process.env.NODE_ENV === 'production') return;
  const session = window.localStorage.getItem('clara.session');
  const db = load();
  const id = db.accounts.find(a => a.email === DEMO_EMAIL)!.id;
  db.accounts = db.accounts.filter(a => a.email !== DEMO_EMAIL);
  const name = state === 'heavy' ? LONG_NAME : 'Clara Demo';
  const fresh = newAccount(DEMO_EMAIL, DEMO_PASSWORD, name);
  // The same id keeps this browser signed in.
  fresh.id = id;
  fresh.me.id = id;
  if (state === 'empty') {
    // Marked as already given, so the normal demo data is not put back. The questionnaire stays answered.
    const days = Array.from({ length: 16 }, (_, i) => new Date(Date.now() - i * DAY)).flatMap(d => [d.toISOString().slice(0, 10), `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`]);
    Object.assign(fresh, { demoScanSeeded: true, demoHistorySeeded: true, demoShelfSeeded: true, demoCardsSeeded: true, demoOrderSetSeeded: true, demoAddressesSeeded: true, demoDiaryDates: days });
  }
  db.accounts.push(fresh);
  for (const key of Object.keys(window.localStorage)) if (key.startsWith('clara.')) window.localStorage.removeItem(key);
  if (session) window.localStorage.setItem('clara.session', session);
  window.localStorage.setItem('clara.user', JSON.stringify({ name, email: DEMO_EMAIL }));
  save(db);
  const put = (key: string, value: unknown) => window.localStorage.setItem(key, JSON.stringify(value));
  // Written here, not left to DemoSeed: the page being left can still run it once and mark it as done.
  window.localStorage.setItem('clara.demoSeed.v1', '1');
  if (state === 'normal') {
    const picks = demoShopPicks();
    put('clara.wishlist', picks.wishlist);
    put('clara.cart', picks.cart);
  } else {
    window.localStorage.setItem('clara.demoSeed.notifications.v2', '1');
  }
  if (state === 'heavy') {
    const full = load(); // with the normal demo data
    const account = full.accounts.find(a => a.id === id)!;
    const priced = PRODUCTS.filter(p => p.price && p.in_stock !== false && p.image_url).sort((a, b) => b.name.length - a.name.length);
    const statuses = ['pending_payment', 'paid', 'shipped', 'delivered', 'refunded'] as const;
    for (let i = 0; i < 14; i += 1) {
      const order = createOrder(account, { items: priced.slice(i, i + 1 + (i % 7)).map((p, n) => ({ product_id: p.id, quantity: 1 + (n % 3) * 4 })), shipping_option: i % 2 ? 'express' : 'standard', shipping_country: 'US' });
      const status = statuses[i % statuses.length];
      Object.assign(order, { number: `CL-3000${10 + i}`, status, created_at: ago(i * 9), paid_at: status === 'pending_payment' ? null : ago(i * 9), payment_sheet: status === 'pending_payment' ? order.payment_sheet : null });
    }
    account.shelf.push(...priced.slice(0, 24).map((p, i) => ({ id: `heavy-shelf-${i}`, product_id: p.id, name: p.name, brand: p.brand, category_code: p.category_code, note: null, image_url: p.image_url ?? null, created_at: ago(i) })));
    account.notes = Array.from({ length: 9 }, (_, i) => ({ id: `heavy-note-${i}`, dermatologist_id: null, title: 'Follow-up visit about redness, texture and the new evening treatment plan', doctor_name: 'Dr. Maximiliana Wolfeschlegelsteinhausen', visited_on: ago(i * 20).slice(0, 10), notes: LONG_NOTE, photo_url: null, doctor_photo_url: null }));
    account.cards = [...(account.cards ?? []), ...['1881', '0005', '9424'].map((last4, i) => ({ id: `heavy-card-${i}`, brand: ['visa', 'amex', 'discover'][i], last4, exp_month: 1 + i, exp_year: 2030 }))];
    account.addresses = [...(account.addresses ?? []), ...Array.from({ length: 6 }, (_, i) => ({ id: `heavy-address-${i}`, kind: 'other' as const, label: i % 2 ? 'Gym' : 'Grandparents, summer house', full_name: LONG_NAME, phone: '(212) 555-0147', phone_country: 'US', street: `${12845 + i} North Saint Bartholomew Memorial Boulevard West`, unit: 'Building 14, Suite 2207B', city: 'Rancho Santa Margarita', region: 'California', postal_code: '92688-1234', country: 'US' }))];
    for (const date of Object.keys(account.diary)) Object.assign(account.diary[date], { notes: LONG_NOTE, concerns: ['redness_sensitivity', 'dryness_dehydration', 'acne_breakouts', 'uneven_texture'] });
    for (let i = 0; i < 12; i += 1) account.scanResults.push({ client_id: `heavy-scan-${i}`, analysed_at: ago(36 + i * 7), ...DEMO_HISTORY[i % DEMO_HISTORY.length].analysis });
    save(full);
    put('clara.wishlist', priced.slice(0, 30).map(p => p.id));
    put('clara.cart', priced.slice(5, 20).map((p, i) => ({ id: p.id, qty: 1 + (i % 9) })));
    put(`clara.notifications@${DEMO_EMAIL}`, Array.from({ length: 40 }, (_, i) => ({ id: `heavy-${i}`, kind: ['order', 'routine', 'scan', 'tip'][i % 4], title: 'Your order of twelve products has been confirmed and is being prepared', body: LONG_NOTE, createdAt: ago(i / 3), read: i % 3 !== 0 })));
  }
  window.location.assign('/home/');
}

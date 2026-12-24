/**
 * Clara's local demo backend.
 *
 * The website runs the app's own code, which talks to the Clara API and Supabase Auth over HTTP. Until a real backend is
 * connected (see src/clara/api/config.ts), this module answers those same requests inside the browser, with the same
 * shapes the API returns. Accounts, plans, orders, diary entries and the rest are kept in this browser's localStorage, so
 * the whole app flow can be tried locally without touching any live server.
 *
 * The product catalogue and the questionnaire are copies of the Clara dev database. Plans are built with the app's own
 * ranking (profile/recommend.ts) instead of the AI service. Payments are simulated: no card is ever charged.
 */
import { LOCAL_ORIGIN } from '@/clara/api/config';
import { focusFor } from '@/clara/profile/plans';
import { DEMO_HISTORY, DEMO_SCAN_ANALYSIS, DEMO_SCAN_ID } from './demoScan';
import type {
  DiaryEntry,
  DiaryEntryInput,
  FormAnswer,
  Me,
  OnboardingForm,
  PaymentsConfig,
  Preferences,
  ProductDetail,
  ProductSummary,
  Recommendation,
  RecommendedProduct,
  ServerOrder,
  ServerReview,
  ServerRoutine,
  ServerRoutineStep,
  SavedAddress,
  SavedAddressInput,
  SavedCard,
  ScanResult,
  WellnessSuggestion,
} from '@/clara/api/endpoints';
import { answersFromForm } from '@/clara/api/onboardingMap';
import { productsFromApi } from '@/clara/catalog/fromApi';
import { byCategory, fitToBudget } from '@/clara/profile/budget';
import { recommend } from '@/clara/profile/recommend';
import { buildProfile } from '@/clara/profile/skinProfile';
import type { ProductCategory } from '@/clara/data/products';
import seed from './products.json';
import { QUESTIONNAIRE } from './questionnaire';
import { DEMO_FORM_ANSWERS } from './demoScan';

type SeedProduct = Omit<ProductDetail, 'concern_codes' | 'highlighted_ingredients'> & { ingredients: ProductDetail['ingredients'] };

const CONCERN_KEYWORDS: Record<string, string[]> = {
  acne_breakouts: ['acne', 'breakout', 'blemish', 'pore'],
  dark_spots: ['dark spot', 'pigment', 'brighten', 'even tone', 'discolor'],
  dryness_dehydration: ['dry', 'hydrat', 'moisture'],
  fine_lines: ['fine line', 'wrinkle', 'firming', 'anti-aging'],
  redness_sensitivity: ['redness', 'sensitive', 'calm', 'soothe'],
  uneven_texture: ['texture', 'smooth', 'exfoliat', 'rough'],
};

/** Same rule as the API (catalog.service.ts): concerns whose keywords appear in the name, benefits or suitable-for text. */
const concernCodesOf = (p: SeedProduct) => {
  const text = `${p.name} ${p.benefits ?? ''} ${p.suitable_for ?? ''}`.toLowerCase();
  return Object.entries(CONCERN_KEYWORDS)
    .filter(([, words]) => words.some(word => text.includes(word)))
    .map(([code]) => code);
};

export const PRODUCTS: ProductDetail[] = (seed as unknown as SeedProduct[]).map(p => ({
  ...p,
  concern_codes: concernCodesOf(p),
  highlighted_ingredients: (p.ingredients ?? []).filter(i => i.is_highlighted).map(i => i.inci_name),
}));
const summaryOf = (p: ProductDetail): ProductSummary => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { description, benefits, how_to_use, suitable_for, cautions, ingredients, ...summary } = p;
  return summary;
};

// ---------------------------------------------------------------------------------------------------------------------
// Storage

type Account = {
  id: string;
  email: string;
  password: string;
  me: Me;
  consents: { id: string; purpose: string; policy_version: string; granted: boolean; granted_at: string | null; revoked_at: string | null; source: string }[];
  preferences: Preferences;
  form: OnboardingForm | null;
  plans: Recommendation[];
  routine: { id: string; morning: Omit<ServerRoutineStep, 'completed'>[]; evening: Omit<ServerRoutineStep, 'completed'>[] } | null;
  ticks: Record<string, string[]>;
  orders: ServerOrder[];
  diary: Record<string, DiaryEntry>;
  shelf: { id: string; product_id: string | null; name: string; brand: string | null; category_code: string; note: string | null; image_url: string | null; created_at: string }[];
  notes: Record<string, unknown>[];
  scanResults: Record<string, unknown>[];
  /** Set once the demo account has been given its demo scan, so a deleted demo scan stays deleted. */
  demoScanSeeded?: boolean;
  demoHistorySeeded?: boolean;
  demoFormSeeded?: boolean;
  /** Diary days the demo has already been given, so an entry the person deletes is not put back. */
  demoDiaryDates?: string[];
  demoShelfSeeded?: boolean;
  demoCardsSeeded?: boolean;
  demoOrderSetSeeded?: boolean;
  demoAddressesSeeded?: boolean;
  /** Saved delivery addresses, the default one first. */
  addresses?: SavedAddress[];
  /** Cards saved at a demo checkout: brand, last four digits and expiry only, as Stripe returns them. */
  cards?: SavedCard[];
  notificationSettings: { shopping: boolean };
};

type Db = { accounts: Account[]; tokens: Record<string, { accountId: string; refresh: string }>; reviews: Record<string, (ServerReview & { accountId: string })[]> };

const KEY = 'clara.localBackend.v1';
// A shared demo login that exists in every browser, so visitors can sign in without signing up (demo mode only).
export const DEMO_EMAIL = 'demo@claraskin.ai';
export const DEMO_PASSWORD = 'clara-demo';
// The Google account offered by "Continue with Google" in the local preview (there is no Google project to sign in with).
export const DEMO_GOOGLE_EMAIL = 'google.demo@claraskin.ai';
export const DEMO_GOOGLE_NAME = 'Clara Google Demo';
export const DEMO_GOOGLE_TOKEN = 'local-google-demo';
/** Keeps the questionnaire answers and what the account's skin, goal and budget read from them, as the server does. */
function submitForm(account: Account, answers: FormAnswer[]) {
  account.form = {
    submission_id: account.form?.submission_id ?? uuid(),
    status: 'completed',
    questionnaire_version: 1,
    answers,
    face_scan_opt_in: answers.find(a => a.question_key === 'face_scan_opt_in')?.option_codes[0] ?? 'continue_without_scan',
  };
  const code = (key: string) => answers.find(a => a.question_key === key)?.option_codes ?? [];
  account.me.onboarding = { status: 'completed', submission_id: account.form.submission_id };
  account.me.skin = { ...account.me.skin, self_reported_skin_type: code('skin_type')[0] ?? null, concerns: code('skin_concerns') };
  account.preferences = { ...account.preferences, primary_goal: code('primary_goal')[0] ?? null, monthly_budget_band: code('monthly_budget')[0] ?? null, category_codes: code('product_interests') };
  return account.form;
}

const withDemo = (db: Db): Db => {
  // Accounts saved in this browser by an older version miss newer fields (diary, shelf, notes...), which made those
  // requests fail with a 500 ("Your diary could not be loaded"). Fill in only what is missing; nothing is overwritten.
  for (const account of db.accounts) {
    const blank = newAccount(account.email, account.password, '') as Record<string, unknown>;
    const stored = account as unknown as Record<string, unknown>;
    for (const key of Object.keys(blank)) if (stored[key] === undefined) stored[key] = blank[key];
  }
  if (!db.accounts.some(a => a.email === DEMO_EMAIL)) db.accounts.push(newAccount(DEMO_EMAIL, DEMO_PASSWORD, 'Clara Demo'));
  // The demo account gets one completed face scan, once, next to any scans made with it in this browser.
  const demo = db.accounts.find(a => a.email === DEMO_EMAIL)!;
  if (!demo.demoScanSeeded) {
    const at = new Date(Date.now() - 2 * 86_400_000).toISOString();
    demo.scanResults = [...(demo.scanResults ?? []).filter(r => r.client_id !== DEMO_SCAN_ID), { client_id: DEMO_SCAN_ID, analysed_at: at, ...DEMO_SCAN_ANALYSIS }];
    if (!demo.me.skin.last_scan_at || demo.me.skin.last_scan_at < at) demo.me.skin.last_scan_at = at;
    demo.demoScanSeeded = true;
  }
  // ...and its earlier scans, once; a scan already there under the same id is left as it is.
  if (!demo.demoHistorySeeded) {
    const have = new Set((demo.scanResults ?? []).map(r => r.client_id));
    const earlier = DEMO_HISTORY.filter(scan => !have.has(scan.id)).map(scan => ({ client_id: scan.id, analysed_at: new Date(Date.now() - scan.daysAgo * 86_400_000).toISOString(), ...scan.analysis }));
    demo.scanResults = [...(demo.scanResults ?? []), ...earlier];
    demo.demoHistorySeeded = true;
  }
  // ...and its latest plan carries the stand-in AI reading of its newest scan (plans saved before that existed lack it).
  const plan = demo.plans?.[0];
  type Stored = { analysed_at: string; metrics: { id: string; level: string }[]; issues?: string[] };
  const newest = ([...(demo.scanResults ?? [])] as Stored[]).sort((x, y) => (x.analysed_at < y.analysed_at ? 1 : -1))[0];
  if (plan && newest && (plan as { demoAi?: number }).demoAi !== 5) {
    const picks = productsFromApi(PRODUCTS.map(summaryOf)).filter(p => plan.products.some(item => item.product_id === p.id));
    plan.limitations = [...plan.limitations.filter(line => !/^[^:]+: /.test(line) || /^No face scan/.test(line)), ...demoPickNotes(demo, plan.products.map(item => item.product_id))];
    Object.assign(plan, { demoAi: 5 }, demoAiReading({ findings: newest.metrics.map(m => ({ feature: m.id, level: m.level })), photo_issues: newest.issues ?? [] }, picks));
  }
  // ...and diary entries on 8 of the last 14 days (never today), dated from today so they stay recent. A day that
  // already has an entry, or was given one before, is left alone.
  const given = new Set(demo.demoDiaryDates ?? []);
  for (const sample of DEMO_DIARY) {
    const day = new Date();
    day.setDate(day.getDate() - sample.daysAgo);
    const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    if (given.has(date) || demo.diary[date]) continue;
    const { daysAgo: _, ...entry } = sample;
    demo.diary[date] = { ...diaryDefaults, ...entry, date, advice: null, updated_at: new Date(day.setHours(21, 0, 0, 0)).toISOString() };
    given.add(date);
  }
  demo.demoDiaryDates = [...given].sort().slice(-60);
  // ...and a finished questionnaire (test answers in line with that photo: mild redness, matte), so its profile is complete.
  if (!demo.demoFormSeeded) {
    if (!demo.form) submitForm(demo, DEMO_FORM_ANSWERS);
    demo.demoFormSeeded = true;
  }
  // ...and a few products on its shelf, from the catalog, once (a product the person removes stays removed).
  if (!demo.demoShelfSeeded) {
    DEMO_SHELF.forEach((name, i) => {
      const product = PRODUCTS.find(p => p.name === name);
      if (!product || demo.shelf.some(item => item.product_id === product.id)) return;
      demo.shelf.push({ id: uuid(), product_id: product.id, name: product.name, brand: product.brand, category_code: product.category_code, note: null, image_url: product.image_url ?? null, created_at: new Date(Date.now() - (i + 1) * 86400000).toISOString() });
    });
    demo.demoShelfSeeded = true;
  }
  // ...and two saved cards (Stripe test cards: only brand, last four and expiry), once.
  if (!demo.demoCardsSeeded) {
    const cards = demo.cards ?? [];
    for (const card of DEMO_CARDS) if (!cards.some(c => c.brand === card.brand && c.last4 === card.last4)) cards.push({ id: `pm_local_${uuid()}`, ...card });
    demo.cards = cards;
    demo.demoCardsSeeded = true;
  }
  // ...and two saved addresses, once, for the kinds it does not have yet.
  if (!demo.demoAddressesSeeded) {
    const addresses = demo.addresses ?? [];
    demo.addresses = [...addresses, ...DEMO_ADDRESSES.filter(sample => !addresses.some(a => a.kind === sample.kind)).map(sample => ({ id: uuid(), ...sample }))];
    demo.demoAddressesSeeded = true;
  }
  // ...and, once, enough sample orders that My Orders shows every type, whatever the account ordered itself.
  if (!demo.demoOrderSetSeeded) {
    const priced = PRODUCTS.filter(p => p.price && p.in_stock !== false);
    const at = (days: number) => new Date(Date.now() - days * 86400000).toISOString();
    for (const [index, sample] of DEMO_ORDERS.entries()) {
      const wanted = DEMO_ORDERS.slice(0, index + 1).filter(o => o.status === sample.status).length;
      if (demo.orders.filter(o => (o.status === 'ordered_from_store' ? 'paid' : o.status) === sample.status).length >= wanted) continue;
      // A number already used belongs to an order the person paid or cancelled: that one stays as they left it.
      let number = sample.number;
      while (demo.orders.some(o => o.number === `CL-${number}`)) number += 1;
      const order = createOrder(demo, { items: priced.slice(...sample.products).map(p => ({ product_id: p.id, quantity: 1 })), shipping_option: sample.shipping, shipping_country: 'US' });
      const day = (days?: number) => (days === undefined ? null : at(days));
      Object.assign(order, { number: `CL-${number}`, status: sample.status, created_at: at(sample.placed), paid_at: sample.status === 'pending_payment' ? null : at(sample.placed), shipped_at: day(sample.shipped), delivered_at: day(sample.delivered), cancelled_at: day(sample.cancelled) });
      if (sample.status !== 'pending_payment') order.payment_sheet = null;
    }
    demo.orders.sort((a, b) => b.created_at.localeCompare(a.created_at));
    demo.demoOrderSetSeeded = true;
  }
  // Sample orders are made without a checkout, so they get a made-up recipient (555-01xx numbers are never real).
  for (const order of demo.orders) if (!order.full_name) Object.assign(order, { full_name: 'Clara Demo', phone: '+1 212 555 0147', shipping_address: '120 Example Street, Apt 4B, New York, NY 10001' });
  // ...and a shipped one was being prepared first.
  for (const order of demo.orders) if (order.shipped_at && !order.ordered_from_store_at) order.ordered_from_store_at = order.paid_at;
  return db;
};
export const load = (): Db => {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return withDemo(JSON.parse(raw) as Db);
  } catch {
    // A broken copy starts fresh.
  }
  return withDemo({ accounts: [], tokens: {}, reviews: {} });
};
export const save = (db: Db) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    // Storage full: this visit still works.
  }
};

/** Files PUT to the demo upload links this visit, as data: addresses, by object key. */
const uploads = new Map<string, string>();

const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const now = () => new Date().toISOString();
const money = (n: number) => n.toFixed(2);

// ---------------------------------------------------------------------------------------------------------------------
// Responses

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
const json = (status: number, body?: unknown) =>
  // A 204 must have no body at all: Response throws for one, even an empty string.
  new Response(body === undefined || status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// ---------------------------------------------------------------------------------------------------------------------
// Supabase Auth (the few endpoints api/auth.ts calls)

function issueToken(db: Db, account: Account) {
  const access = `local-${uuid()}`;
  const refresh = `local-r-${uuid()}`;
  db.tokens[access] = { accountId: account.id, refresh };
  return { access_token: access, refresh_token: refresh, expires_in: 3600 * 24 * 30, token_type: 'bearer', user: { email: account.email, identities: [{}] } };
}

export function newAccount(email: string, password: string, name: string): Account {
  const id = uuid();
  return {
    id,
    email,
    password,
    me: {
      id,
      email,
      role: 'user',
      display_name: name || null,
      birth_date: null,
      state_province: null,
      address_line: null,
      avatar_url: null,
      market_code: 'US',
      locale: 'en',
      skin: { self_reported_skin_type: null, concerns: [], last_scan_at: null },
      onboarding: { status: 'not_started', submission_id: null },
    },
    consents: [],
    preferences: { goal_codes: [], avoid_codes: [], morning_time: null, evening_time: null, next_scan_on: null, primary_goal: null, monthly_budget_band: null, category_codes: [] },
    form: null,
    plans: [],
    routine: null,
    ticks: {},
    orders: [],
    diary: {},
    shelf: [],
    notes: [],
    scanResults: [],
    notificationSettings: { shopping: true },
  };
}

function auth(db: Db, path: string, body: Record<string, unknown>, bearer: string | null): unknown {
  const email = String(body.email ?? '').trim().toLowerCase();
  if (path.startsWith('/signup')) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(422, 'email_address_invalid', 'Invalid email');
    if (String(body.password ?? '').length < 6) throw new HttpError(422, 'weak_password', 'Weak password');
    if (db.accounts.some(a => a.email === email)) throw new HttpError(422, 'user_already_exists', 'User exists');
    const account = newAccount(email, String(body.password), String((body.data as { display_name?: string })?.display_name ?? ''));
    db.accounts.push(account);
    return issueToken(db, account);
  }
  if (path.startsWith('/token?grant_type=password')) {
    const account = db.accounts.find(a => a.email === email && a.password === String(body.password ?? ''));
    if (!account) throw new HttpError(400, 'invalid_credentials', 'Invalid login credentials');
    return issueToken(db, account);
  }
  if (path.startsWith('/token?grant_type=refresh_token')) {
    const entry = Object.entries(db.tokens).find(([, value]) => value.refresh === body.refresh_token);
    const account = entry && db.accounts.find(a => a.id === entry[1].accountId);
    if (!entry || !account) throw new HttpError(400, 'refresh_token_not_found', 'Invalid refresh token');
    delete db.tokens[entry[0]];
    return issueToken(db, account);
  }
  if (path.startsWith('/token?grant_type=id_token')) {
    // Demo Google: the token the local preview's Google account chooser hands out signs in (or up) the demo Google account.
    if (body.provider !== 'google' || body.id_token !== DEMO_GOOGLE_TOKEN) throw new HttpError(400, 'bad_jwt', 'Invalid Google sign-in. Please try again.');
    let account = db.accounts.find(a => a.email === DEMO_GOOGLE_EMAIL);
    if (!account) {
      account = newAccount(DEMO_GOOGLE_EMAIL, uuid(), DEMO_GOOGLE_NAME);
      db.accounts.push(account);
    }
    return issueToken(db, account);
  }
  if (path.startsWith('/logout')) {
    if (bearer) delete db.tokens[bearer];
    return {};
  }
  if (path.startsWith('/recover')) {
    return {};
  }
  throw new HttpError(404, 'not_found', 'Not found');
}

// ---------------------------------------------------------------------------------------------------------------------
// Plans and routine

const LAYER: Record<string, string> = { Cleanser: 'cleansers', Serum: 'serums', Moisturizer: 'moisturizers', Sunscreen: 'sunscreens', Exfoliant: 'exfoliants', 'Eye care': 'eye_care' };
const BUDGET: Record<string, number | null> = { under_20: 20, '20_50': 50, '50_100': 100, '100_plus': null, no_budget: null };
const CATEGORIES: ProductCategory[] = ['Cleanser', 'Serum', 'Moisturizer', 'Sunscreen'];

/** The AI code for each of the phone's four readings (the reverse of analysis/scanCards SAME_AS_PHONE). */
const AI_CODE: Record<string, string> = { redness: 'redness', shine: 'shine', darkCircles: 'dark_circles', blemishes: 'blemishes' };
/** The questionnaire concern a product helps with, for each reading, to attach the plan's own pick to a wellness note. */
const CONCERN_OF: Record<string, string> = { redness: 'redness', shine: 'oiliness', blemishes: 'acne' };

/**
 * Demo mode only: stands in for the AI service, so the Scan tab shows what it would (results, wellness, photo notes).
 * Built from the scan's own on-device readings and the app's own words (profile/plans focus text); nothing is invented
 * about the skin. The dermatologist notice stays off: only the real AI service may advise that.
 */
type DemoPick = { id: string; name: string; category: string; helpsWith?: string[] };
/** Demo only: the four wellness tips of the app's Scan tab (titles and disclaimer as the owner supplied them), each with a demo product. */
// shortcut: the winter, water and rest texts end with our own words after the app's visible start; swap in the app's exact text when we have it.
function demoSuggestions(picks: DemoPick[]): WellnessSuggestion[] {
  const of = (category: string, prefer?: RegExp) => {
    const kind = picks.filter(p => p.category === category);
    return (kind.find(p => prefer?.test(p.name)) ?? kind[0])?.id;
  };
  const ids = (...list: (string | undefined)[]) => list.filter((id): id is string => !!id);
  const named = (pattern: RegExp) => picks.find(p => pattern.test(p.name))?.id;
  return [
    { topic: 'goal', title: 'Working toward an even tone', text: 'Focusing on protection and gentle care each day can help support a more even-looking tone over time.', product_ids: ids(named(/^City Sunscreen Serum/) ?? of('Sunscreen'), named(/^Active Mineral Sunscreen/)) },
    { topic: 'season', title: 'Winter weather adjustments', text: 'The dry air in winter can draw moisture away from the skin. Using a richer moisturizer can help it feel comfortable.', product_ids: ids(of('Moisturizer', /cream/i)) },
    { topic: 'hydration', title: 'Water intake', text: 'Sipping water throughout the day can help support the way the skin feels.', product_ids: ids(of('Serum', /hyalur|niacin/i)) },
    { topic: 'sleep', title: 'Consistent rest', text: 'Aiming for a regular sleep schedule can help support the overall look of your skin.', product_ids: ids(of('Moisturizer', /night/i)) },
  ];
}
const DEMO_WELLNESS_REMINDER =
  'These are wellness suggestions that can help support how your skin looks and feels. Results vary from person to person. This is general skin wellness advice, not medical advice.';

function demoAiReading(scan: unknown, picks: DemoPick[]): Pick<Recommendation, 'scan_results' | 'photo_issues' | 'wellness'> {
  const sent = scan as { findings?: { feature: string; level: string }[]; photo_issues?: string[] } | null;
  if (!sent?.findings?.length) return { scan_results: [], wellness: null };
  const LEVELS = ['none', 'mild', 'moderate', 'high'];
  // Only what the phone found: an AI "none" would turn the phone's own wording ("Matte", "Not noticeable") into "Not seen".
  const results = sent.findings
    .filter(finding => AI_CODE[finding.feature] && ['mild', 'moderate', 'high'].includes(finding.level))
    .map(finding => ({ code: AI_CODE[finding.feature], level: (LEVELS.includes(finding.level) ? finding.level : 'unknown') as ScanResult['level'], confidence: 'medium' }));
  const notes = sent.findings
    .filter(finding => ['mild', 'moderate', 'high'].includes(finding.level) && focusFor(finding.feature))
    .map(finding => {
      const focus = focusFor(finding.feature)!;
      const concern = CONCERN_OF[finding.feature];
      return {
        concern_code: AI_CODE[finding.feature],
        level: finding.level as 'mild' | 'moderate' | 'high',
        source: 'photo' as const,
        note: focus.title,
        habit: focus.body,
        product_ids: picks.filter(p => concern && p.helpsWith?.includes(concern)).slice(0, 1).map(p => p.id),
      };
    });
  return {
    scan_results: results,
    photo_issues: sent.photo_issues ?? [],
    wellness: { intro: null, notes, suggestions: demoSuggestions(productsFromApi(PRODUCTS.map(summaryOf)).filter(p => p.inStock !== false)), reminder: DEMO_WELLNESS_REMINDER },
  };
}

const FLAG_NAMES: Record<string, string> = { fragrance: 'fragrance', retinol: 'retinol', exfoliating_acid: 'exfoliating acids', essential_oil: 'essential oils' };
const FLAG_TIP: Record<string, string> = {
  retinol: 'Use it in the evening and wear SPF during the day.',
  exfoliating_acid: 'Start a few times a week and wear SPF during the day.',
  fragrance: 'Patch test it first.',
  essential_oil: 'Patch test it first.',
};
/**
 * Demo only: "Notes on your picks" (the plan's limitations), standing in for the AI service. One note per pick that
 * contains a flagged ingredient, in the app's ingredient-check words ("Contains retinol."), with more care when the
 * answers say the skin is sensitive or the person avoids that ingredient. A pick with nothing to flag says who it is made
 * for; a sunscreen, when to put it on again.
 */
function demoPickNotes(account: Account, pickIds: string[]): string[] {
  const profile = buildProfile(answersFromForm(account.form?.answers ?? [], QUESTIONNAIRE));
  const sensitive = profile.sensitivity === 'very' || profile.sensitivity === 'sometimes';
  return pickIds.flatMap(id => {
    const product = PRODUCTS.find(p => p.id === id);
    const flags = (product?.ingredient_flags ?? []).filter(flag => FLAG_NAMES[flag]);
    // No flagged ingredient: the product's own label caution, when it has a real one.
    const caution = product?.cautions?.trim();
    if (!flags.length) {
      if (!caution || /no label warnings/i.test(caution)) {
        if (product?.category_code === 'sunscreens') return [`${product.name}: put it on again every two hours when you are outdoors.`];
        const suits = product?.suitable_for?.replace(/^suitable for /i, '');
        return suits ? [`${product!.name}: made for ${suits[0].toLowerCase()}${suits.slice(1)}`] : [];
      }
      return [`${product!.name}: ${caution}${sensitive ? ' Your skin is sometimes sensitive, so start slowly.' : ''}`.replace('sometimes sensitive', profile.sensitivity === 'very' ? 'very sensitive' : 'sometimes sensitive')];
    }
    return flags.map(flag => {
      const avoided = (profile.avoid as string[]).includes(flag === 'exfoliating_acid' ? 'acids' : flag === 'essential_oil' ? 'essential-oils' : flag);
      const care = avoided
        ? `You told us you avoid ${FLAG_NAMES[flag]}, so swap it if you prefer.`
        : sensitive
          ? `Your skin is ${profile.sensitivity === 'very' ? 'very' : 'sometimes'} sensitive, so patch test it and start slowly.`
          : FLAG_TIP[flag];
      return `${product!.name}: contains ${FLAG_NAMES[flag]}. ${care}`;
    });
  });
}

function buildPlan(account: Account, scan: unknown): Recommendation {
  const answers = answersFromForm(account.form?.answers ?? [], QUESTIONNAIRE);
  const profile = buildProfile(answers);
  const products = productsFromApi(PRODUCTS.map(summaryOf));
  const { ordered } = recommend(products, { ...profile, budgetCeiling: undefined });
  const options = byCategory(ordered);
  const fit = fitToBudget(options, CATEGORIES, profile.budgetCeiling);
  const best = CATEGORIES.flatMap(c => options.get(c)?.slice(0, 1) ?? []);
  const toItem = (rank: number) => (p: (typeof products)[number]): RecommendedProduct => ({
    product_id: p.id,
    variant_id: p.id,
    rank,
    name: p.name,
    brand: p.brand,
    category_code: LAYER[p.category] ?? 'serums',
    currency_code: p.currency || 'USD',
    amount: money(p.amount),
    reason_codes: [],
    explanation: null,
    guidance: null,
  });
  const budgetBand = account.form?.answers.find(a => a.question_key === 'monthly_budget')?.option_codes[0];
  const ceiling = budgetBand ? BUDGET[budgetBand] : null;
  const routineTotal = fit.picks.reduce((s, p) => s + p.amount, 0);
  const bestTotal = best.reduce((s, p) => s + p.amount, 0);
  const plan: Recommendation = {
    id: uuid(),
    basis: 'self_reported',
    rule_version: 'web-local-1',
    limitations: [...(scan ? [] : ['No face scan was used: this plan is built from your answers.']), ...demoPickNotes(account, fit.picks.map(p => p.id))],
    summary: null,
    safety: null,
    ...demoAiReading(scan, fit.picks),
    products: fit.picks.map((p, i) => toItem(i + 1)(p)),
    best_products: best.map((p, i) => toItem(i + 1)(p)),
    budget: {
      ceiling: ceiling == null ? null : money(ceiling),
      currency_code: 'USD',
      routine_total: money(routineTotal),
      best_total: money(bestTotal),
      within_budget: ceiling == null || routineTotal <= ceiling,
      best_exceeds_budget: ceiling != null && bestTotal > ceiling,
    },
  };
  // The routine saved with the plan: the same step types the API keeps (see api/routineSync.ts).
  const pick = (category: ProductCategory) => fit.picks.find(p => p.category === category)?.id ?? null;
  const step = (position: number, step_type: string, title: string, product_id: string | null) => ({ step_id: uuid(), position, step_type, title, product_id });
  account.routine = {
    id: uuid(),
    morning: [step(1, 'cleanse', 'Cleanse', pick('Cleanser')), step(2, 'treat', 'Treat', pick('Serum')), step(3, 'nourish', 'Nourish & protect', pick('Sunscreen'))],
    evening: [step(1, 'cleanse', 'Cleanse', pick('Cleanser')), step(2, 'treat', 'Treat', pick('Serum')), step(3, 'moisturise', 'Moisturise', pick('Moisturizer'))],
  };
  return plan;
}

function routineFor(account: Account, date: string): ServerRoutine {
  if (!account.routine) return { routine_id: null, completed_count: 0, step_count: 0, morning: [], evening: [] };
  const done = new Set(account.ticks[date] ?? []);
  const mark = (s: Omit<ServerRoutineStep, 'completed'>) => ({ ...s, completed: done.has(s.step_id) });
  const morning = account.routine.morning.map(mark);
  const evening = account.routine.evening.map(mark);
  return { routine_id: account.routine.id, completed_count: [...morning, ...evening].filter(s => s.completed).length, step_count: morning.length + evening.length, morning, evening };
}

// ---------------------------------------------------------------------------------------------------------------------
// Orders

const PAYMENTS: PaymentsConfig = {
  checkout_enabled: true,
  provider: 'stripe',
  payment_sheet_enabled: true,
  shipping_options: [
    { id: 'standard', amount: '5.99', region: 'domestic', title: 'Standard', eta: '5–7 business days', free_over: '50.00' },
    { id: 'express', amount: '12.99', region: 'domestic', title: 'Express', eta: '2–3 business days', free_over: null },
    { id: 'next_day', amount: '24.99', region: 'domestic', title: 'Next day', eta: 'Next business day', free_over: null },
    { id: 'intl_standard', amount: '19.99', region: 'international', title: 'International standard', eta: '10–15 business days', free_over: null },
    { id: 'intl_fast', amount: '39.99', region: 'international', title: 'International express', eta: '4–6 business days', free_over: null },
  ],
};

export function createOrder(account: Account, body: Record<string, unknown>): ServerOrder {
  const items = (body.items as { product_id: string; quantity: number }[]).map(line => {
    const p = PRODUCTS.find(x => x.id === line.product_id);
    if (!p || !p.price) throw new HttpError(422, 'PRODUCT_UNAVAILABLE', 'A product in your cart is no longer available.');
    if (p.in_stock === false) throw new HttpError(422, 'OUT_OF_STOCK', `${p.name} is out of stock.`);
    const unit = Number(p.price.amount);
    return { product_id: p.id, name: p.name, brand: p.brand, image_url: p.image_url, quantity: line.quantity, unit_amount: money(unit), line_amount: money(unit * line.quantity) };
  });
  const subtotal = items.reduce((s, i) => s + Number(i.line_amount), 0);
  const option = PAYMENTS.shipping_options.find(o => o.id === body.shipping_option) ?? PAYMENTS.shipping_options[0];
  const shipping = option.free_over && subtotal >= Number(option.free_over) ? 0 : Number(option.amount);
  const created = now();
  const order: ServerOrder = {
    id: uuid(),
    number: `CL-${String(Date.now()).slice(-6)}`,
    status: 'pending_payment',
    currency_code: 'USD',
    subtotal_amount: money(subtotal),
    shipping_option: option.id,
    shipping_amount: money(shipping),
    total_amount: money(subtotal + shipping),
    full_name: String(body.full_name ?? ''),
    email: String(body.email ?? ''),
    phone: String(body.phone ?? ''),
    shipping_address: String(body.shipping_address ?? ''),
    delivery_note: (body.delivery_note as string) || null,
    carrier: null,
    tracking_number: null,
    shipping_country: String(body.shipping_country ?? 'US'),
    paid_at: null,
    ordered_from_store_at: null,
    shipped_at: null,
    delivered_at: null,
    cancelled_at: null,
    created_at: created,
    items,
    checkout_url: null,
    // A pretend client secret: the web checkout sees "local" and simulates the payment instead of calling Stripe.
    payment_sheet: { client_secret: `local_secret_${uuid()}`, publishable_key: 'pk_local' },
  };
  account.orders.unshift(order);
  return order;
}

/** Simulated payment: called by the web checkout when the local backend is in use. */
/** The demo payment sheet's Pay: marks the order paid and, when asked, keeps the card's brand, last four and expiry. */
export function localMarkPaid(orderId: string, saveCard?: Omit<SavedCard, 'id'>) {
  const db = load();
  for (const account of db.accounts) {
    const order = account.orders.find(o => o.id === orderId);
    if (order) {
      order.status = 'paid';
      order.paid_at = now();
      order.payment_sheet = null;
      if (saveCard) {
        const cards = account.cards ?? [];
        const same = cards.some(c => c.brand === saveCard.brand && c.last4 === saveCard.last4 && c.exp_month === saveCard.exp_month && c.exp_year === saveCard.exp_year);
        account.cards = same ? cards : [...cards, { id: `pm_local_${uuid()}`, ...saveCard }];
      }
      save(db);
      return;
    }
  }
}

/**
 * The local preview's stand-in for the password-reset email's link: sets a new password for the account with this
 * email. False when there is no such account (the reset email would not have been sent).
 */
export function localResetPassword(email: string, password: string): boolean {
  const db = load();
  const account = db.accounts.find(a => a.email === email.trim().toLowerCase());
  if (!account) return false;
  account.password = password;
  // As a real reset does, every session signed in with the old password ends.
  for (const [token, entry] of Object.entries(db.tokens)) if (entry.accountId === account.id) delete db.tokens[token];
  save(db);
  return true;
}

/** The cards saved by the account that placed this order (the demo payment sheet offers them first). */
export function localCardsForOrder(orderId: string): SavedCard[] {
  return load().accounts.find(a => a.orders.some(o => o.id === orderId))?.cards ?? [];
}

// ---------------------------------------------------------------------------------------------------------------------
// Router

function accountFor(db: Db, bearer: string | null): Account {
  const token = bearer ? db.tokens[bearer] : undefined;
  const account = token && db.accounts.find(a => a.id === token.accountId);
  if (!account) throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in again.');
  return account;
}

const DEMO_CARDS: Omit<SavedCard, 'id'>[] = [
  { brand: 'visa', last4: '4242', exp_month: 8, exp_year: 2029 },
  { brand: 'mastercard', last4: '4444', exp_month: 11, exp_year: 2028 },
];

/** Made-up addresses for the demo account. */
const DEMO_ADDRESSES: SavedAddressInput[] = [
  { kind: 'home', label: null, full_name: 'Clara Demo', phone: '(212) 555-0147', phone_country: 'US', street: '221 Rose Lane', unit: '', city: 'Springfield', region: 'Illinois', postal_code: '62704', country: 'US' },
  { kind: 'office', label: null, full_name: 'Clara Demo', phone: '(212) 555-0147', phone_country: 'US', street: '48 Juniper Avenue', unit: 'Floor 3', city: 'Springfield', region: 'Illinois', postal_code: '62701', country: 'US' },
];

/** The demo account's sample orders: days ago for each date, and which catalog products (a range of the priced ones). */
const DEMO_ORDERS: { number: number; status: ServerOrder['status']; placed: number; shipped?: number; delivered?: number; cancelled?: number; products: [number, number]; shipping: string }[] = [
  { number: 205374, status: 'pending_payment', placed: 1, products: [2, 4], shipping: 'standard' },
  { number: 205241, status: 'pending_payment', placed: 2, products: [6, 7], shipping: 'express' },
  { number: 205116, status: 'paid', placed: 3, products: [4, 6], shipping: 'standard' },
  { number: 204977, status: 'shipped', placed: 5, shipped: 3, products: [7, 10], shipping: 'standard' },
  { number: 204811, status: 'delivered', placed: 12, shipped: 9, delivered: 6, products: [0, 2], shipping: 'standard' },
  { number: 203954, status: 'delivered', placed: 34, shipped: 32, delivered: 29, products: [10, 11], shipping: 'express' },
  { number: 204502, status: 'cancelled', placed: 20, cancelled: 19, products: [11, 13], shipping: 'standard' },
];

/**
 * Products for the demo account's wishlist and cart (kept in the browser, not here): priced, in stock, with a photo,
 * and none of the products on its shelf or in its sample orders.
 */
export function demoShopPicks(): { wishlist: string[]; cart: { id: string; qty: number }[] } {
  const priced = PRODUCTS.filter(p => p.price && p.in_stock !== false);
  const taken = new Set([...priced.slice(0, 13).map(p => p.id)]);
  const free = priced.filter(p => p.image_url && !taken.has(p.id) && !DEMO_SHELF.includes(p.name));
  return { wishlist: free.slice(0, 4).map(p => p.id), cart: free.slice(4, 7).map((p, i) => ({ id: p.id, qty: i === 0 ? 2 : 1 })) };
}

/** Catalog products the demo account already owns. */
const DEMO_SHELF = ['Hydrating Facial Cleanser', 'Skin Renewing Vitamin C Serum', 'Hydrating Hyaluronic Acid Serum', 'Hydro Boost Water Gel', 'Anthelios Ultra-Light Fluid SPF 60'];

/** The demo account's diary: test entries using the diary's own options (feel 1-5, concern codes, levels 1-3). */
const DEMO_DIARY: (Partial<DiaryEntryInput> & { daysAgo: number })[] = [
  { daysAgo: 1, skin_feel: 4, concerns: ['redness_sensitivity'], concern_levels: { redness_sensitivity: 1 }, morning_routine_done: true, evening_routine_done: true, notes: 'Redness calmer after the new moisturizer.' },
  { daysAgo: 2, skin_feel: 3, concerns: ['dryness_dehydration'], concern_levels: { dryness_dehydration: 2 }, morning_routine_done: true, evening_routine_done: false, notes: 'Cold wind outside, cheeks felt tight.' },
  { daysAgo: 3, skin_feel: 4, concerns: [], morning_routine_done: true, evening_routine_done: true, new_products: 'Moisturizing Cream', reaction: 'none', notes: 'Started the new cream tonight.' },
  { daysAgo: 5, skin_feel: 2, concerns: ['acne_breakouts', 'redness_sensitivity'], concern_levels: { acne_breakouts: 2, redness_sensitivity: 2 }, morning_routine_done: false, evening_routine_done: true, notes: 'Two spots on the chin. Slept badly.' },
  { daysAgo: 7, skin_feel: 3, concerns: ['oiliness'], concern_levels: { oiliness: 1 }, morning_routine_done: true, evening_routine_done: true, notes: null },
  { daysAgo: 8, skin_feel: 5, concerns: [], morning_routine_done: true, evening_routine_done: true, notes: 'Skin felt smooth and even all day.' },
  { daysAgo: 10, skin_feel: 4, concerns: ['uneven_texture'], concern_levels: { uneven_texture: 1 }, morning_routine_done: true, evening_routine_done: false, new_products: 'Niacinamide Serum', reaction: 'mild', reaction_note: 'A little tingling for a few minutes.', notes: null },
  { daysAgo: 12, skin_feel: 3, concerns: ['dryness_dehydration'], concern_levels: { dryness_dehydration: 1 }, morning_routine_done: true, evening_routine_done: true, notes: 'Drank more water today.' },
];

const diaryDefaults: DiaryEntryInput = {
  skin_feel: null,
  concerns: [],
  concern_levels: {},
  morning_routine_done: null,
  evening_routine_done: null,
  new_products: null,
  reaction: null,
  reaction_note: null,
  notes: null,
};

function reviewList(db: Db, productId: string, me: Account | null) {
  const items = (db.reviews[productId] ?? []).map(({ accountId, ...r }) => ({ ...r, mine: me?.id === accountId }));
  const average = items.length ? items.reduce((s, r) => s + r.rating, 0) / items.length : null;
  return { items, count: items.length, average };
}

function api(db: Db, method: string, url: URL, body: Record<string, unknown>, bearer: string | null): [number, unknown] {
  const path = url.pathname.replace(/^\/api\/v1/, '');
  const parts = path.split('/').filter(Boolean);
  const optionalAccount = () => {
    try {
      return accountFor(db, bearer);
    } catch {
      return null;
    }
  };

  // Public
  if (path === '/health') return [200, { status: 'ok', service: 'clara-web-local' }];
  if (path === '/questionnaires/onboarding/active') return [200, QUESTIONNAIRE];
  if (path === '/payments/config') return [200, PAYMENTS];
  if (path === '/events') return [202, undefined];
  if (path === '/dermatologists') return [200, []];
  if (parts[0] === 'products' && parts.length === 1) {
    const category = url.searchParams.get('category');
    const q = url.searchParams.get('q')?.toLowerCase();
    const items = PRODUCTS.filter(p => (!category || p.category_code === category) && (!q || `${p.name} ${p.brand}`.toLowerCase().includes(q))).map(summaryOf);
    return [200, { items, next_cursor: null }];
  }
  if (parts[0] === 'products' && parts.length === 2) {
    const product = PRODUCTS.find(p => p.id === parts[1]);
    if (!product) throw new HttpError(404, 'NOT_FOUND', 'This product is no longer available.');
    return [200, product];
  }
  if (parts[0] === 'products' && parts[2] === 'reviews') {
    if (method === 'GET') return [200, reviewList(db, parts[1], optionalAccount())];
    const me = accountFor(db, bearer);
    const list = (db.reviews[parts[1]] ?? []).filter(r => r.accountId !== me.id);
    if (method === 'PUT') {
      const author = (me.me.display_name ?? me.email).split(/\s+/);
      list.unshift({
        id: uuid(),
        accountId: me.id,
        author: `${author[0]}${author[1] ? ` ${author[1][0]}.` : ''}`,
        rating: Number(body.rating),
        body: String(body.body ?? ''),
        created_at: now(),
        helpful_count: 0,
        helpful_by_me: false,
        mine: true,
      });
    }
    db.reviews[parts[1]] = list;
    return method === 'PUT' ? [200, reviewList(db, parts[1], me)] : [204, undefined];
  }
  if (parts[0] === 'reviews') return [204, undefined];
  // Signed uploads (consultation photos): accepted, but the demo does not keep the file.
  if (parts[0] === 'uploads') return [200, undefined];

  // Signed in
  const account = accountFor(db, bearer);
  if (path === '/me') {
    if (method === 'GET') return [200, account.me];
    if (method === 'PATCH') {
      account.me = { ...account.me, ...(body as Partial<Me>) };
      return [200, account.me];
    }
    if (method === 'DELETE') {
      db.accounts = db.accounts.filter(a => a.id !== account.id);
      Object.keys(db.tokens).forEach(t => db.tokens[t].accountId === account.id && delete db.tokens[t]);
      return [204, undefined];
    }
  }
  if (path === '/me/export') {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password, ...rest } = account;
    return [200, { exported_at: now(), ...rest }];
  }
  if (path === '/consents') {
    if (method === 'GET') return [200, { items: account.consents }];
    const consent = {
      id: uuid(),
      purpose: String(body.purpose),
      policy_version: String(body.policy_version),
      granted: !!body.granted,
      granted_at: body.granted ? now() : null,
      revoked_at: body.granted ? null : now(),
      source: String(body.source ?? 'web'),
    };
    account.consents = [...account.consents.filter(c => c.purpose !== consent.purpose), consent];
    return [201, consent];
  }
  if (path === '/me/preferences') {
    if (method === 'PUT') account.preferences = { ...account.preferences, ...(body as Partial<Preferences>) };
    return [200, account.preferences];
  }
  if (path === '/me/notification-settings') {
    if (method === 'PUT') account.notificationSettings = body as { shopping: boolean };
    return [200, account.notificationSettings];
  }
  if (path === '/me/avatar/upload-url') {
    const object_key = `avatars/${account.id}/${uuid()}.jpg`;
    return [200, { upload_url: `${LOCAL_ORIGIN}/uploads/${object_key}`, method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, object_key }];
  }
  if (path === '/me/avatar' && method === 'PUT') {
    account.me.avatar_url = uploads.get(String(body.object_key)) ?? null;
    return [200, { avatar_url: account.me.avatar_url }];
  }
  if (path.startsWith('/me/push-devices') || path.startsWith('/me/avatar')) return [204, undefined];
  if (path === '/onboarding/form') {
    if (method === 'GET') {
      if (!account.form) throw new HttpError(404, 'NOT_FOUND', 'No onboarding yet.');
      return [200, account.form];
    }
    return [200, submitForm(account, (body.answers as FormAnswer[]) ?? [])];
  }
  if (path === '/recommendations' && method === 'POST') {
    const plan = buildPlan(account, body.scan);
    account.plans.unshift(plan);
    account.plans = account.plans.slice(0, 10);
    return [201, plan];
  }
  if (path === '/recommendations/latest') {
    if (!account.plans[0]) throw new HttpError(404, 'NOT_FOUND', 'No plan yet.');
    return [200, account.plans[0]];
  }
  if (path === '/routines/current') return [200, routineFor(account, url.searchParams.get('date') ?? now().slice(0, 10))];
  // The app calls /routines/current/steps/{step}/complete (api/endpoints setRoutineStepDone).
  if (parts[0] === 'routines' && parts[2] === 'steps' && parts[4] === 'complete') {
    const date = url.searchParams.get('date') ?? now().slice(0, 10);
    const set = new Set(account.ticks[date] ?? []);
    if (method === 'POST') set.add(parts[3]);
    else set.delete(parts[3]);
    account.ticks[date] = [...set];
    const r = routineFor(account, date);
    return [200, { step_id: parts[3], completed_count: r.completed_count, step_count: r.step_count }];
  }
  if (path === '/orders') {
    if (method === 'GET') return [200, { items: account.orders }];
    return [201, createOrder(account, body)];
  }
  if (path === '/orders/stock-check') {
    const ids = (body.product_ids as string[]) ?? [];
    return [200, { checked: true, items: ids.map(id => PRODUCTS.find(p => p.id === id)).filter(Boolean).map(p => ({ product_id: p!.id, in_stock: p!.in_stock ?? null, amount: p!.price?.amount ?? null, currency_code: p!.price?.currency_code ?? null })) }];
  }
  if (parts[0] === 'orders' && parts.length >= 2) {
    const order = account.orders.find(o => o.id === parts[1]);
    if (!order) throw new HttpError(404, 'NOT_FOUND', 'Order not found.');
    if (parts[2] === 'cancel') {
      if (order.status !== 'pending_payment') throw new HttpError(409, 'ORDER_NOT_CANCELLABLE', 'This order has been paid and can no longer be cancelled here.');
      order.status = 'cancelled';
      order.cancelled_at = now();
      order.payment_sheet = null;
    }
    return [200, order];
  }
  if (parts[0] === 'me' && parts[1] === 'addresses') {
    const addresses = account.addresses ?? [];
    if (!parts[2] && method === 'GET') return [200, addresses];
    const current = addresses.find(a => a.id === parts[2]);
    if (parts[2] && !current) throw new HttpError(404, 'NOT_FOUND', 'That address is not saved any more.');
    if (method === 'DELETE') {
      account.addresses = addresses.filter(a => a !== current);
      return [204, undefined];
    }
    // The default address is the first one, as with cards.
    if (current && parts[3] === 'default') {
      account.addresses = [current, ...addresses.filter(a => a !== current)];
      return [200, account.addresses];
    }
    const text = (key: keyof SavedAddressInput) => String(body[key] ?? '').trim();
    const kind = (['home', 'office'] as const).find(k => k === body.kind) ?? 'other';
    const saved: SavedAddress = { id: current?.id ?? uuid(), kind, label: kind === 'other' ? text('label') : null, full_name: text('full_name'), phone: text('phone'), phone_country: text('phone_country'), street: text('street'), unit: text('unit'), city: text('city'), region: text('region'), postal_code: text('postal_code'), country: text('country') };
    if (!saved.full_name || !saved.phone || !saved.street || !saved.city || !saved.country || saved.label === '') throw new HttpError(400, 'INVALID', 'Check the address and try again.');
    account.addresses = current ? addresses.map(a => (a === current ? saved : a)) : [...addresses, saved];
    return [current ? 200 : 201, saved];
  }
  if (path === '/payments/methods' && method === 'POST') {
    // Only what Stripe would return for a saved card: brand, last four and expiry. Never the number or security code.
    const card = { brand: String(body.brand ?? ''), last4: String(body.last4 ?? '').slice(-4), exp_month: Number(body.exp_month), exp_year: Number(body.exp_year) };
    if (!card.brand || !/^\d{4}$/.test(card.last4) || !(card.exp_month >= 1 && card.exp_month <= 12) || !(card.exp_year > 2000)) throw new HttpError(400, 'INVALID', 'Check the card details and try again.');
    const cards = account.cards ?? [];
    const same = cards.find(c => c.brand === card.brand && c.last4 === card.last4 && c.exp_month === card.exp_month && c.exp_year === card.exp_year);
    if (same) return [200, same];
    const saved = { id: `pm_local_${uuid()}`, ...card };
    account.cards = [...cards, saved];
    return [201, saved];
  }
  if (path === '/payments/methods') return [200, account.cards ?? []];
  // The default card is the first one: making a card the default moves it to the front.
  if (parts[0] === 'payments' && parts[1] === 'methods' && parts[2] && parts[3] === 'default' && method === 'POST') {
    const card = (account.cards ?? []).find(c => c.id === parts[2]);
    if (!card) throw new HttpError(404, 'NOT_FOUND', 'That card is not saved any more.');
    account.cards = [card, ...(account.cards ?? []).filter(c => c.id !== card.id)];
    return [200, account.cards];
  }
  if (parts[0] === 'payments' && parts[1] === 'methods' && parts[2] && method === 'DELETE') {
    if (!(account.cards ?? []).some(c => c.id === parts[2])) throw new HttpError(404, 'NOT_FOUND', 'That card is not saved any more.');
    account.cards = (account.cards ?? []).filter(c => c.id !== parts[2]);
    return [204, undefined];
  }
  if (parts[0] === 'diary') {
    if (parts[1] === 'summary') {
      const today = url.searchParams.get('today') ?? now().slice(0, 10);
      const dates = Object.keys(account.diary).sort();
      let streak = 0;
      const day = new Date(`${today}T12:00:00`);
      while (account.diary[day.toISOString().slice(0, 10)]) {
        streak += 1;
        day.setDate(day.getDate() - 1);
      }
      const weekAgo = new Date(`${today}T12:00:00`);
      weekAgo.setDate(weekAgo.getDate() - 6);
      const last7 = dates.filter(d => d >= weekAgo.toISOString().slice(0, 10) && d <= today).map(d => account.diary[d]);
      const feels = last7.map(e => e.skin_feel).filter((n): n is number => n != null);
      return [200, { today_logged: !!account.diary[today], streak_days: streak, entries_last_7_days: last7.length, average_feel_last_7_days: feels.length ? feels.reduce((a, b) => a + b, 0) / feels.length : null, last_entry_date: dates[dates.length - 1] ?? null }];
    }
    if (parts.length === 1) {
      const from = url.searchParams.get('from') ?? '0000';
      const to = url.searchParams.get('to') ?? '9999';
      return [200, { items: Object.values(account.diary).filter(e => e.date >= from && e.date <= to).sort((a, b) => a.date.localeCompare(b.date)) }];
    }
    const date = parts[1];
    if (method === 'DELETE') {
      delete account.diary[date];
      return [204, undefined];
    }
    if (method === 'PUT') {
      account.diary[date] = { ...diaryDefaults, ...(body as Partial<DiaryEntryInput>), date, advice: null, updated_at: now() };
      return [200, account.diary[date]];
    }
    if (!account.diary[date]) throw new HttpError(404, 'NOT_FOUND', 'No entry.');
    return [200, account.diary[date]];
  }
  if (path === '/me/shelf') {
    if (method === 'GET') return [200, { items: account.shelf }];
    const product = body.product_id ? PRODUCTS.find(p => p.id === body.product_id) : undefined;
    const item = {
      id: uuid(),
      product_id: product?.id ?? null,
      name: product?.name ?? String(body.name ?? ''),
      brand: product?.brand ?? ((body.brand as string) || null),
      category_code: product ? product.category_code : String(body.category_code ?? 'other'),
      note: (body.note as string) || null,
      // A photo the person uploaded comes as a small data URL (downscaled in the browser).
      image_url: product?.image_url ?? (typeof body.image_url === 'string' && body.image_url.startsWith('data:image/') ? body.image_url : null),
      created_at: now(),
    };
    account.shelf.unshift(item);
    return [201, item];
  }
  if (parts[0] === 'me' && parts[1] === 'shelf' && parts[2]) {
    account.shelf = account.shelf.filter(s => s.id !== parts[2]);
    return [204, undefined];
  }
  if (path === '/me/consultations') {
    if (method === 'GET') return [200, account.notes];
    const photo = (key: unknown) => (typeof key === 'string' ? uploads.get(key) ?? null : null);
    const note = { id: uuid(), dermatologist_id: null, title: null, ...body, photo_url: photo(body.photo_object_key), doctor_photo_url: photo(body.doctor_photo_object_key) };
    account.notes.unshift(note);
    return [201, note];
  }
  if (path === '/me/consultations/photo-upload-url') {
    const object_key = `consultations/${account.id}/${uuid()}.jpg`;
    return [200, { upload_url: `${LOCAL_ORIGIN}/uploads/${object_key}`, method: 'PUT', headers: { 'Content-Type': String(body.content_type ?? 'image/jpeg') }, object_key }];
  }
  if (parts[0] === 'me' && parts[1] === 'consultations' && parts[2]) {
    if (method === 'DELETE') {
      account.notes = account.notes.filter(n => n.id !== parts[2]);
      return [204, undefined];
    }
    account.notes = account.notes.map(n => (n.id === parts[2] ? { ...n, ...body } : n));
    return [200, account.notes.find(n => n.id === parts[2])];
  }
  if (path === '/scan-results') return [200, { items: account.scanResults }];
  if (parts[0] === 'scan-results' && parts[1]) {
    if (method === 'DELETE') {
      account.scanResults = account.scanResults.filter(r => r.client_id !== parts[1]);
      return [204, undefined];
    }
    account.scanResults = [...account.scanResults.filter(r => r.client_id !== parts[1]), { client_id: parts[1], ...body }];
    account.me.skin.last_scan_at = now();
    return [200, { client_id: parts[1], ...body }];
  }
  // Scan photo uploads (opt-in model training) are not kept by the local backend.
  if (parts[0] === 'scans') throw new HttpError(503, 'NOT_AVAILABLE', 'Photo upload is not available in this preview.');
  throw new HttpError(404, 'NOT_FOUND', `No local handler for ${method} ${path}`);
}

// ---------------------------------------------------------------------------------------------------------------------
// fetch hook

let installed = false;

/** Answers requests for the local backend's origin; every other request goes to the network as usual. */
export function installLocalBackend() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    // Relative addresses (the face models, page assets) are resolved against the page, as fetch itself does.
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.href);
    if (url.origin !== LOCAL_ORIGIN) return realFetch(input, init);
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);
    const bearer = headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? null;
    let body: Record<string, unknown> = {};
    try {
      body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    } catch {
      body = {};
    }
    if (url.pathname.startsWith('/uploads/') && init?.body instanceof Blob) {
      const file = init.body;
      uploads.set(url.pathname.slice('/uploads/'.length), await new Promise<string>(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      }));
    }
    // A short pause, so loading states show as they would against a real server.
    await new Promise(resolve => setTimeout(resolve, 120));
    const db = load();
    try {
      if (url.pathname.startsWith('/supabase/auth/v1')) {
        const result = auth(db, url.pathname.replace('/supabase/auth/v1', '') + url.search, body, bearer);
        save(db);
        return json(200, result);
      }
      const [status, result] = api(db, method, url, body, bearer);
      save(db);
      return json(status, result);
    } catch (error) {
      if (error instanceof HttpError) {
        const isAuth = url.pathname.startsWith('/supabase');
        return json(error.status, isAuth ? { error_code: error.code, msg: error.message } : { code: error.code, message: error.message });
      }
      return json(500, { code: 'LOCAL_ERROR', message: String(error) });
    }
  };
}

import type { ServerScan } from './scanFindings';
import { USING_LOCAL_BACKEND } from './config';
import { api } from './http';

/** One function per Clara API call, with the shapes the Swagger document describes. */

export type Me = {
  id: string;
  email: string;
  role: string;
  display_name: string | null;
  birth_date: string | null;
  state_province: string | null;
  address_line: string | null;
  avatar_url: string | null;
  market_code: string | null;
  locale: string;
  skin: { self_reported_skin_type: string | null; concerns: string[]; last_scan_at: string | null };
  onboarding: { status: 'not_started' | 'in_progress' | 'completed' | string; submission_id: string | null };
};

export type ProfilePatch = Partial<{ display_name: string; birth_date: string; state_province: string; address_line: string; market_code: string; locale: string }>;

export type ConsentPurpose = 'facial_image_processing' | 'camera_access' | 'photo_library' | 'terms_of_service' | 'ai_model_training';
export type Consent = { id: string; purpose: ConsentPurpose; policy_version: string; granted: boolean; granted_at: string | null; revoked_at: string | null; source: string };

export type Preferences = {
  goal_codes: string[];
  avoid_codes: string[];
  morning_time: string | null;
  evening_time: string | null;
  next_scan_on: string | null;
  primary_goal: string | null;
  monthly_budget_band: string | null;
  category_codes: string[];
};
export type PreferencesPut = { goal_codes: string[]; avoid_codes: string[]; morning_time?: string; evening_time?: string; next_scan_on?: string };

export type FormAnswer = { question_key: string; option_codes: string[]; text_value?: string | null };
export type OnboardingForm = { submission_id: string; status: string; questionnaire_version: number; answers: FormAnswer[]; face_scan_opt_in: string };

export type QuestionnaireOption = { code: string; label: string; position: number };
export type QuestionnaireQuestion = {
  key: string;
  position: number;
  prompt: string;
  help_text?: string;
  selection_mode: 'single' | 'multi';
  required: boolean;
  min_selections: number;
  max_selections: number | null;
  options: QuestionnaireOption[];
};
export type Questionnaire = { id: string; key: string; version: number; locale: string; title: string; questions: QuestionnaireQuestion[] };

export const getHealth = () => api<{ status: string; service: string }>('/health', { auth: false });
export const getMe = () => api<Me>('/me', { retryOnServerError: true });
export const patchMe = (patch: ProfilePatch) => api<Me>('/me', { method: 'PATCH', body: patch });
export const listConsents = () => api<{ items: Consent[] }>('/consents');
export const postConsent = (consent: { purpose: ConsentPurpose; policy_version: string; granted: boolean; source: string }) => api<Consent>('/consents', { method: 'POST', body: consent });
export const getPreferences = () => api<Preferences>('/me/preferences');
export const putPreferences = (preferences: PreferencesPut) => api<Preferences>('/me/preferences', { method: 'PUT', body: preferences });
export const getActiveQuestionnaire = () => api<Questionnaire>('/questionnaires/onboarding/active', { auth: false });
export const postOnboardingForm = (answers: FormAnswer[]) => api<OnboardingForm>('/onboarding/form', { method: 'POST', body: { answers } });
export const getOnboardingForm = () => api<OnboardingForm>('/onboarding/form');
/** Everything the server holds about the signed-in person, as one JSON document. */
export const exportMyData = () => api<Record<string, unknown>>('/me/export');
/** Permanently deletes the signed-in account and everything stored with it. */
export const deleteMyAccount = () => api<void>('/me', { method: 'DELETE' });

/** A product as GET /products lists it. Amounts are decimal strings ("24.00"). */
export type ProductPrice = { currency_code: string; amount: string; compare_at_amount: string | null };
export type ProductSummary = {
  id: string;
  name: string;
  brand: string;
  /** cleansers, moisturizers, serums, sunscreens, exfoliants or eye_care */
  category_code: string;
  price: ProductPrice | null;
  rating_avg: number | null;
  rating_count: number | null;
  image_url: string | null;
  badge_code: string | null;
  /** Questionnaire concern codes the product text speaks to. */
  concern_codes: string[];
  /** Avoid-list codes the product conflicts with: fragrance, retinol, essential_oils. */
  restriction_codes: string[];
  highlighted_ingredients: string[];
  /** Ingredients the AI service flagged: fragrance, retinol, exfoliating_acid, essential_oil. Missing on older servers. */
  ingredient_flags?: string[];
  /**
   * ingredient_list: checked against the full list, so a missing flag means it is not there. name_and_description: only the
   * name and description were read, so a missing flag proves nothing. Null: not checked.
   */
  ingredient_flags_basis?: 'ingredient_list' | 'name_and_description' | null;
  /** A store Clara buys from has it in stock; null when Clara has no store offer on record. */
  in_stock?: boolean | null;
  /** A paid placement, labelled so it is not mistaken for a personal match. */
  sponsored?: boolean;
};
export type ProductPage = { items: ProductSummary[]; next_cursor: string | null };
export type ProductIngredient = { inci_name: string; display_name: string; is_highlighted: boolean };
export type ProductDetail = ProductSummary & {
  description: string | null;
  benefits: string | null;
  how_to_use: string | null;
  suitable_for: string | null;
  cautions: string | null;
  ingredients: ProductIngredient[];
};

const query = (params: Record<string, string | number | undefined>) =>
  Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');

/** Works signed in or as a guest; the market must be given for a guest. */
export const listProducts = (params: { market: string; limit?: number; cursor?: string }) =>
  api<ProductPage>(`/products?${query(params)}`, { auth: 'optional' });
export const getProduct = (id: string, market: string) => api<ProductDetail>(`/products/${encodeURIComponent(id)}?${query({ market })}`, { auth: 'optional' });

export type RecommendedProduct = {
  product_id: string;
  variant_id: string;
  rank: number;
  name: string;
  brand: string;
  category_code: string;
  currency_code: string;
  amount: string;
  reason_codes: string[];
  explanation: string | null;
  /** The AI service's advice for using this product; null when it gave none. */
  guidance?: { periods: string[]; frequency: string | null; cautions: string[]; wellness_tip?: string | null } | null;
};
export type PlanBudget = {
  /** The monthly ceiling from the questionnaire; null with no budget. */
  ceiling: string | null;
  currency_code: string | null;
  routine_total: string;
  best_total: string;
  within_budget: boolean;
  best_exceeds_budget: boolean;
};
/** One wellness note from the AI service: what it noted for a concern, one everyday habit, and plan products for it. */
export type WellnessNote = {
  concern_code: string;
  level: 'mild' | 'moderate' | 'high';
  /** Who found it: the photo scan or the person's own answers. */
  source: 'photo' | 'questionnaire';
  note: string;
  habit: string | null;
  product_ids: string[];
};
/** A wellness suggestion beyond the findings (goals, everyday life, season), from the AI. */
export type WellnessSuggestion = { topic: string; title: string; text: string; product_ids: string[] };
export type PlanWellness = { intro: string | null; notes: WellnessNote[]; suggestions?: WellnessSuggestion[]; reminder: string };
/** One thing the face scan assessed, from the AI service. level "unknown" means "not assessed", never a finding. */
export type ScanResult = { code: string; level: 'none' | 'mild' | 'moderate' | 'high' | 'unknown'; confidence: string | null };

export type Recommendation = {
  id: string;
  /** 'self_reported' (Clara's rules) or 'ai_assisted' (the AI service's picks). */
  basis: string;
  rule_version: string;
  limitations: string[];
  summary?: string | null;
  /** Set when the AI service advises seeing a doctor or dermatologist: show the advice above the products. */
  safety?: { refer_to_professional: boolean; reason: string | null } | null;
  /** What the face scan assessed, to show before the products. Empty or missing when no scan was used. */
  scan_results?: ScanResult[];
  /** The AI's own problems with this plan's photo (heavy_filter_or_makeup, blurry...): see analysis/aiPhotoIssues. */
  photo_issues?: string[];
  /** The AI's wellness notes for this plan's findings: shown word for word, always with the reminder. */
  wellness?: PlanWellness | null;
  /** Picks within the monthly budget, best first. The server's routine is built from these. */
  products: RecommendedProduct[];
  /** The best pick of each category regardless of price. */
  best_products?: RecommendedProduct[];
  budget?: PlanBudget;
};

/**
 * Builds the signed-in person's plan from their saved answers and preferences, and replaces their routine on the server.
 * The same key returns the same plan, so a retry never builds a second one.
 */
/** One step of the routine the server keeps (built with the plan). `completed` is for the day asked about. */
export type ServerRoutineStep = { step_id: string; position: number; step_type: string; title: string; product_id: string | null; completed: boolean };
export type ServerRoutine = { routine_id: string | null; completed_count: number; step_count: number; morning: ServerRoutineStep[]; evening: ServerRoutineStep[] };

/** The routine saved with the plan, with ticks for `date` (YYYY-MM-DD, the phone's own day). Empty before a plan exists. */
export const getRoutine = (date: string) => api<ServerRoutine>(`/routines/current?date=${encodeURIComponent(date)}`);

/** Ticks (or unticks) one step for `date`. Doing it twice changes nothing. */
export const setRoutineStepDone = (stepId: string, date: string, done: boolean) =>
  api<{ step_id: string; completed_count: number; step_count: number }>(`/routines/current/steps/${stepId}/complete?date=${encodeURIComponent(date)}`, {
    method: done ? 'POST' : 'DELETE',
  });

/** A review written in Clara (author shown as first name and initial). */
export type ServerReview = { id: string; author: string; rating: number; body: string; created_at: string; helpful_count: number; helpful_by_me: boolean; mine: boolean };
export type ReviewList = { items: ServerReview[]; count: number; average: number | null };

// Anyone can read reviews (a guest too); the token is sent only when signed in, so "mine" and "helpful" are known.
export const listReviews = (productId: string) => api<ReviewList>(`/products/${productId}/reviews`, { auth: 'optional' });
/** Writes the signed-in person's review, replacing their earlier one; returns the updated list. */
export const writeReview = (productId: string, rating: number, body: string) =>
  api<ReviewList>(`/products/${productId}/reviews`, { method: 'PUT', body: { rating, body } });
export const deleteReview = (productId: string) => api<void>(`/products/${productId}/reviews`, { method: 'DELETE' });
export type ReportReason = 'spam' | 'offensive' | 'misleading' | 'other';
// Reporting hides the review from the reporter (three reports hide it from everyone); hiding an author hides all their reviews from me.
export const reportReview = (reviewId: string, reason: ReportReason) => api<void>(`/reviews/${reviewId}/report`, { method: 'POST', body: { reason } });
export const hideReviewAuthor = (reviewId: string) => api<void>(`/reviews/${reviewId}/hide-author`, { method: 'POST' });
export const markHelpful = (reviewId: string, on: boolean) => api<void>(`/reviews/${reviewId}/helpful`, { method: on ? 'PUT' : 'DELETE' });

/** The plan the server saved last for the signed-in person; 404 when none has been built yet. */
export const getLatestRecommendation = () => api<Recommendation>('/recommendations/latest');

/** Building a plan can take as long as the AI service does, plus the server's own work. */
const PLAN_TIMEOUT_MS = 60000;

/**
 * `scan` is what the phone read from the newest face scan (findings only); the server passes it to the AI service, and the
 * country the person chose (`country`, ISO code, optional) so the AI allows for the weather and season there.
 */
export const createRecommendation = (submissionId: string, market: string, idempotencyKey: string, scan?: ServerScan | null, country?: string) =>
  api<Recommendation>('/recommendations', {
    method: 'POST',
    body: { submission_id: submissionId, market_code: market, ...(scan ? { scan } : {}), ...(country ? { country } : {}) },
    headers: { 'Idempotency-Key': idempotencyKey },
    // The server waits for the AI service (about 10 s, up to 25 s) before it answers.
    timeoutMs: PLAN_TIMEOUT_MS,
  });

export type ServerShippingOption = 'standard' | 'express' | 'next_day' | 'intl_standard' | 'intl_fast';
export type OrderStatus = 'pending_payment' | 'paid' | 'ordered_from_store' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';

export type PaymentsConfig = {
  checkout_enabled: boolean;
  provider: 'stripe' | null;
  /** Payment inside the app with Stripe's payment sheet; false (or missing, on an older server) = Stripe's page. */
  payment_sheet_enabled?: boolean;
  /** `amount` is the fee for the order; `free_over` the items total from which it is free (null: never free). Missing on older servers. */
  shipping_options: { id: ServerShippingOption; amount: string; region?: 'domestic' | 'international'; title?: string; eta?: string; free_over?: string | null }[];
};

export type OrderItem = { product_id: string; name: string; brand: string; image_url: string | null; quantity: number; unit_amount: string; line_amount: string };

export type ServerOrder = {
  id: string;
  number: string;
  status: OrderStatus;
  currency_code: string;
  subtotal_amount: string;
  shipping_option: ServerShippingOption;
  shipping_amount: string;
  total_amount: string;
  full_name: string;
  email: string;
  phone: string;
  shipping_address: string;
  delivery_note: string | null;
  carrier: string | null;
  tracking_number: string | null;
  /** Where it is delivered (ISO 3166 code); missing on older servers, where every order went to the US. */
  shipping_country?: string;
  paid_at: string | null;
  ordered_from_store_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  items: OrderItem[];
  /** Stripe's payment page while the order waits for payment. */
  checkout_url?: string | null;
  /** What Stripe's in-app payment sheet needs (only right after placing the order with payment_flow sheet). */
  /** customer_id and customer_session_client_secret (newer servers) let the sheet offer and save the person's cards. */
  payment_sheet?: { client_secret: string; publishable_key: string; customer_id?: string; customer_session_client_secret?: string } | null;
};

/** A card saved with Stripe: only its brand, last four digits and expiry ever reach the app. */
export type SavedCard = { id: string; brand: string; last4: string; exp_month: number; exp_year: number };
export const listPaymentMethods = () => api<SavedCard[]>('/payments/methods');
/**
 * Demo backend only: keeps a card's brand, last four and expiry. With the real backend a card is saved through Stripe
 * (startCardSetup and Stripe's own form).
 */
export const savePaymentMethod = (card: Omit<SavedCard, 'id'>) => api<SavedCard>('/payments/methods', { method: 'POST', body: card });
/** What Stripe's form needs to save a card with no order; nothing is charged. */
export type CardSetup = { client_secret: string; publishable_key: string; customer_id: string; customer_session_client_secret: string };
export const startCardSetup = () => api<CardSetup>('/payments/methods/setup', { method: 'POST' });
/** Demo backend only: makes a saved card the default (the first one), which checkout and the payment sheet pick first. */
export const setDefaultPaymentMethod = (id: string) => api<SavedCard[]>(`/payments/methods/${encodeURIComponent(id)}/default`, { method: 'POST' });
export const deletePaymentMethod = (id: string) => api<void>(`/payments/methods/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** A delivery address kept with the account. The list comes with the default one first, like saved cards. */
export type SavedAddress = {
  id: string;
  kind: 'home' | 'office' | 'other';
  /** The person's own name for it, only when kind is 'other'. */
  label: string | null;
  full_name: string;
  /** National number, with the country (ISO code) whose dialling code it uses. */
  phone: string;
  phone_country: string;
  street: string;
  unit: string;
  city: string;
  region: string;
  postal_code: string;
  country: string;
};
export type SavedAddressInput = Omit<SavedAddress, 'id'>;

/** An address as the real API keeps it: no kind or label, and empty parts are null. Every change answers with the whole list. */
type ApiAddress = Omit<SavedAddress, 'kind' | 'label' | 'unit' | 'region' | 'postal_code'> & { unit: string | null; region: string | null; postal_code: string | null; is_default: boolean };
type ApiAddresses = { items: ApiAddress[] };

const fromApi = ({ is_default: _first, ...address }: ApiAddress): SavedAddress => ({
  ...address,
  unit: address.unit ?? '',
  region: address.region ?? '',
  postal_code: address.postal_code ?? '',
  kind: 'other',
  label: address.city,
});
const toApi = ({ full_name, phone, phone_country, street, unit, city, region, postal_code, country }: SavedAddressInput) => ({
  full_name,
  phone: phone.replace(/\D/g, ''),
  phone_country,
  street,
  unit,
  city,
  region,
  postal_code,
  country,
});
const addressPath = (id: string) => `/me/addresses/${encodeURIComponent(id)}`;

export const listAddresses = async (): Promise<SavedAddress[]> =>
  USING_LOCAL_BACKEND ? api<SavedAddress[]>('/me/addresses') : (await api<ApiAddresses>('/me/addresses')).items.map(fromApi);

/** Adds an address, or changes the one with this id. */
export const saveAddress = async (address: SavedAddressInput, id?: string): Promise<SavedAddress> => {
  const method = id ? 'PUT' : 'POST';
  const path = id ? addressPath(id) : '/me/addresses';
  if (USING_LOCAL_BACKEND) {
    return api<SavedAddress>(path, { method, body: address });
  }
  const { items } = await api<ApiAddresses>(path, { method, body: toApi(address) });
  // The default comes first, then the newest: a new address is second, unless it is the only one.
  const saved = id ? items.find(item => item.id === id) : items[1] ?? items[0];
  if (!saved) {
    throw new Error('The address could not be saved. Try again.');
  }
  return fromApi(saved);
};

/** Makes an address the default, and answers with the whole list, the default first. */
export const setDefaultAddress = async (id: string): Promise<SavedAddress[]> => {
  if (USING_LOCAL_BACKEND) {
    return api<SavedAddress[]>(`${addressPath(id)}/default`, { method: 'POST' });
  }
  const address = (await listAddresses()).find(item => item.id === id);
  if (!address) {
    throw new Error('This address is not saved any more.');
  }
  const { items } = await api<ApiAddresses>(addressPath(id), { method: 'PUT', body: { ...toApi(address), is_default: true } });
  return items.map(fromApi);
};
export const deleteAddress = (id: string) => api<void>(`/me/addresses/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** Opens the payment again for an order that still waits for it, e.g. from My Orders. The demo backend's order has it already. */
export const payOrder = (orderId: string) =>
  USING_LOCAL_BACKEND ? getOrder(orderId) : api<ServerOrder>(`/orders/${encodeURIComponent(orderId)}/pay`, { method: 'POST' });

/** Cancels an order that is still waiting for payment (nothing was charged). The server refuses once it is paid. */
export const cancelOrder = (orderId: string) => api<ServerOrder>(`/orders/${encodeURIComponent(orderId)}/cancel`, { method: 'POST' });

export type NewOrder = {
  items: { product_id: string; quantity: number }[];
  shipping_option: ServerShippingOption;
  market_code: string;
  full_name: string;
  email: string;
  phone: string;
  shipping_address: string;
  delivery_note?: string;
  /** sheet = pay inside the app; page = Stripe's payment page in the browser. */
  payment_flow?: 'sheet' | 'page';
  /** Where it is delivered (ISO 3166 code): US or CA gets USA/Canada delivery, any other country international delivery. */
  shipping_country: string;
};

/** Whether checkout is switched on, and Clara's delivery prices. */
export const getPaymentsConfig = () => api<PaymentsConfig>('/payments/config', { auth: false });

/**
 * Places the order at Clara's prices and returns Stripe's payment page. The same key returns the same order and page,
 * so tapping "Place Order" twice never creates two orders.
 */
export const createOrder = (order: NewOrder, idempotencyKey: string) =>
  api<ServerOrder>('/orders', { method: 'POST', body: order, headers: { 'Idempotency-Key': idempotencyKey } });

export const listOrders = () => api<{ items: ServerOrder[] }>('/orders');

/** Store stock and price checked now (the wishlist, when it opens): an out-of-stock product can be back, or repriced. */
export type StockCheck = { items: { product_id: string; in_stock: boolean | null; amount: string | null; currency_code: string | null }[]; checked: boolean };
export const checkStock = (productIds: string[], market: string) =>
  api<StockCheck>('/orders/stock-check', { method: 'POST', body: { product_ids: productIds.slice(0, 50), market_code: market } });

export const getOrder = (id: string) => api<ServerOrder>(`/orders/${encodeURIComponent(id)}`);

/** Skin diary: one entry per day, keyed by the phone's own date (YYYY-MM-DD). */
export type DiaryReaction = 'none' | 'mild' | 'severe';
export type DiaryEntryInput = {
  skin_feel: number | null;
  concerns: string[];
  /** How bad each ticked concern was: 1 mild, 2 moderate, 3 strong. */
  concern_levels: Record<string, number>;
  morning_routine_done: boolean | null;
  evening_routine_done: boolean | null;
  new_products: string | null;
  reaction: DiaryReaction | null;
  reaction_note: string | null;
  notes: string | null;
};
export type DiaryEntry = DiaryEntryInput & { date: string; advice: string | null; updated_at: string };
export type DiarySummary = { today_logged: boolean; streak_days: number; entries_last_7_days: number; average_feel_last_7_days: number | null; last_entry_date: string | null };

export const listDiary = (from: string, to: string) => api<{ items: DiaryEntry[] }>(`/diary?from=${from}&to=${to}`);
export const getDiarySummary = (today: string) => api<DiarySummary>(`/diary/summary?today=${today}`);
export const saveDiaryEntry = (date: string, entry: DiaryEntryInput) => api<DiaryEntry>(`/diary/${date}`, { method: 'PUT', body: entry });
export const deleteDiaryEntry = (date: string) => api<void>(`/diary/${date}`, { method: 'DELETE' });

/** This phone's push token, so the server can send cart reminders and back-in-stock alerts here. */
export const registerPushDevice = (token: string, platform: 'ios' | 'android', timeZone?: string) =>
  api<void>('/me/push-devices', { method: 'POST', body: { token, platform, ...(timeZone ? { time_zone: timeZone } : {}) } });
/** Stops pushes to this phone for the signed-in account (on sign-out). */
export const unregisterPushDevice = (token: string) => api<void>(`/me/push-devices/${encodeURIComponent(token)}`, { method: 'DELETE' });
export type NotificationSettings = { shopping: boolean };
export const getNotificationSettings = () => api<NotificationSettings>('/me/notification-settings');
export const saveNotificationSettings = (settings: NotificationSettings) => api<NotificationSettings>('/me/notification-settings', { method: 'PUT', body: settings });

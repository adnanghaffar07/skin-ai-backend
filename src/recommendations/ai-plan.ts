import { scanResults } from '../ai/ai-response.js';
import { AI_FRAME_ANGLES, AI_SCHEMA_VERSION, type AiFrameAngle, type AiPhotoReading, type AiProduct, type AiRecommendRequest, type AiRecommendResponse, type AiScan, type AiScanFrame, type AiScanFrameInput, type AiScanLevels, type AiWellness } from '../ai/ai.types.js';

/**
 * The phone's photo problems in the AI service's words. Problems with no AI equivalent (too bright, tilted...) are left out:
 * the service ignores unknown values anyway.
 */
const AI_PHOTO_ISSUES: Record<string, string> = {
  eyewear: 'eyes_covered',
  'face-cut-off': 'face_partly_hidden',
  'face-turned': 'face_partly_hidden',
  'face-unclear': 'face_partly_hidden',
  'too-dark': 'low_light',
  blurry: 'blurry',
  'face-small': 'face_too_far',
  'tinted-light': 'heavy_filter_or_makeup',
};
import { productKey, type SavedProduct } from '../ai/product-intake.repository.js';
import { ceilingFor, fitToBudget } from './budget.js';
import { aiCategories, budgetLimitations, CATEGORY_ORDER, ranked, wantedCategories, type Plan, type RankedProduct } from './ranking.js';
import type { ProfileContext } from './recommendations.repository.js';

/** How many products to ask the AI service for. */
export const AI_MAX_PRODUCTS = 12;

/** The person's answers as the AI service expects them. No name, email, birth date or ids. */
const SCAN_FEATURES = ['redness', 'shine', 'darkCircles', 'blemishes'];
const SCAN_LEVELS = ['none', 'mild', 'moderate', 'high'];
const PHOTO_ISSUES = /^[a-z][a-z-]{1,30}$/;

/**
 * The scan findings the app sent, checked and cut down to the contract's shape; anything else is dropped. Null when
 * nothing usable was sent, so the AI service treats the plan as questionnaire only.
 */
export function cleanScan(raw: unknown, now: Date = new Date()): AiScan | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const input = raw as Record<string, unknown>;
  const captured = typeof input.captured_at === 'string' ? new Date(input.captured_at) : null;
  if (!captured || Number.isNaN(captured.getTime()) || captured.getTime() > now.getTime() + 5 * 60 * 1000) {
    return null;
  }
  const unique = cleanFindings(input.findings);
  if (!unique.length) {
    return null;
  }
  // A continuous scan's photos: at most 8, each with a known angle and at least one reading.
  const frames = (Array.isArray(input.frames) ? input.frames : [])
    .filter((f): f is Record<string, unknown> => !!f && typeof f === 'object' && AI_FRAME_ANGLES.includes(f.angle as AiFrameAngle))
    .map(f => ({ angle: f.angle as AiFrameAngle, findings: cleanFindings(f.findings), photo_issues: cleanIssues(f.photo_issues) }))
    .filter(f => f.findings.length > 0)
    .slice(0, 8);
  return {
    source: 'on_device',
    captured_at: captured.toISOString(),
    findings: unique,
    photo_issues: cleanIssues(input.photo_issues),
    ...(frames.length ? { frames } : {}),
    ...(typeof input.photo_key === 'string' && input.photo_key.length <= 200 ? { photo_key: input.photo_key } : {}),
    // An earlier reading only matters when the photo itself is not sent again.
    ...(typeof input.photo_key !== 'string' && photoReading(input.photo_reading) ? { photo_reading: photoReading(input.photo_reading)! } : {}),
  };
}

/** An earlier photo reading the app sent back, checked like the AI service's own answer; null when it has no findings. */
export function photoReading(raw: unknown): AiPhotoReading | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const input = raw as Record<string, unknown>;
  const results = scanResults(input.scan_results);
  if (!results.length) {
    return null;
  }
  const refer = input.refer_to_professional === true;
  const reason = refer && typeof input.reason === 'string' && input.reason.trim() ? input.reason.trim().slice(0, 300) : null;
  return { scan_results: results, refer_to_professional: refer, reason };
}

/** Photo codes in the concern words profile.concerns takes (contract 4a; dark_circles since the 2026-12-11 AI version). */
const PHOTO_CONCERN: Record<string, string> = {
  acne_breakouts: 'acne_breakouts',
  comedones: 'acne_breakouts',
  dark_circles: 'dark_circles',
  dark_spots: 'dark_spots',
  patchy_pigmentation: 'dark_spots',
  dryness_dehydration: 'dryness_dehydration',
  fine_lines: 'fine_lines',
  redness_sensitivity: 'redness_sensitivity',
  uneven_texture: 'uneven_texture',
};

/** The person's concerns plus what an earlier photo reading found (mild or more), so products still answer to it. */
export function concernsWithReading(concerns: string[], reading: AiPhotoReading | null | undefined): string[] {
  const found = (reading?.scan_results ?? [])
    // The same rule the app uses for a finding: mild or stronger, and not something the AI was unsure of.
    .filter(result => (result.level === 'mild' || result.level === 'moderate' || result.level === 'high') && result.confidence !== 'low')
    .flatMap(result => (PHOTO_CONCERN[result.code] ? [PHOTO_CONCERN[result.code]] : []));
  return [...new Set([...concerns, ...found])];
}

/** What only the AI's own look at the photo can report; the phone has no reading for these. */
const PHOTO_ONLY_RESULTS = new Set(['comedones', 'enlarged_pores', 'fine_lines', 'patchy_pigmentation']);

/**
 * Whether the AI read the photo it was sent: false when it says it could not use it (contract: analysis.limitations),
 * null when the answer does not tell.
 */
export function photoWasRead(response: Pick<AiRecommendResponse, 'limitations' | 'scan_results'>): boolean | null {
  if (response.limitations.some(line => /photo could not be used/i.test(line))) {
    return false;
  }
  return response.scan_results.some(result => PHOTO_ONLY_RESULTS.has(result.code)) ? true : null;
}

/** Known features with known levels, once each, score kept to 0-100. */
function cleanFindings(raw: unknown): AiScan['findings'] {
  const findings = (Array.isArray(raw) ? raw : [])
    .filter((f): f is Record<string, unknown> => !!f && typeof f === 'object')
    .filter(f => SCAN_FEATURES.includes(f.feature as string) && SCAN_LEVELS.includes(f.level as string))
    .map(f => ({
      feature: f.feature as string,
      level: f.level as string,
      score: typeof f.score === 'number' && Number.isFinite(f.score) ? Math.max(0, Math.min(100, Math.round(f.score))) : null,
    }));
  return findings.filter((f, i) => findings.findIndex(o => o.feature === f.feature) === i);
}

function cleanIssues(raw: unknown): string[] {
  const issues = (Array.isArray(raw) ? raw : []).filter((issue): issue is string => typeof issue === 'string' && PHOTO_ISSUES.test(issue));
  return [...new Set(issues)].slice(0, 10);
}

/** The phone's photo problems in the AI service's words, unknown ones left out. */
const aiIssues = (issues: string[]) => [...new Set(issues.map(issue => AI_PHOTO_ISSUES[issue]).filter((issue): issue is string => !!issue))];

/** One frame as the AI service reads it: its angle, the levels read from it, and its capture problems. */
function aiFrame(frame: AiScanFrameInput): AiScanFrame {
  const out: AiScanFrame = { angle: frame.angle };
  for (const finding of frame.findings) {
    out[finding.feature as 'redness' | 'shine' | 'darkCircles' | 'blemishes'] = finding.level;
  }
  const issues = aiIssues(frame.photo_issues);
  return issues.length ? { ...out, photo_issues: issues } : out;
}

/**
 * The scan in the AI service's shape. A continuous scan goes as its frames; the service takes the middle value across
 * them (AI layer, Dec 2026). A single-photo scan with all four readings goes in the old flat shape, which every version
 * of the service reads. One with a reading missing (dark circles behind glasses, say) goes as a single front frame:
 * frames may leave a feature out, so the readings that were made still count instead of the whole scan being dropped
 * ("No photo was analysed"). A missing reading is never sent as "none".
 */
/** The scan with the photo link added, or the photo link alone when the phone sent no readings. */
export function withPhoto(scan: AiRecommendRequest['scan'], imageUrl: string | null): AiRecommendRequest['scan'] {
  if (!imageUrl) {
    return scan;
  }
  // The AI service reads frames OR a photo: next to frames it ignored the photo, so live-camera scans never got the AI's
  // own reading. The photo goes alone then; the frames are asked with only when it could not be read (see build).
  return scan && !('frames' in scan) ? { ...scan, image_url: imageUrl } : { image_url: imageUrl };
}

export function scanLevels(scan: AiScan | null): AiScanLevels | { frames: AiScanFrame[] } | null {
  if (!scan) {
    return null;
  }
  if (scan.frames?.length) {
    return { frames: scan.frames.map(aiFrame) };
  }
  const level = (feature: string) => scan.findings.find(f => f.feature === feature)?.level;
  const redness = level('redness');
  const shine = level('shine');
  const darkCircles = level('darkCircles');
  const blemishes = level('blemishes');
  if (!(redness && shine && darkCircles && blemishes)) {
    return { frames: [aiFrame({ angle: 'front', findings: scan.findings, photo_issues: scan.photo_issues })] };
  }
  const issues = aiIssues(scan.photo_issues);
  return { redness, shine, darkCircles, blemishes, ...(issues.length ? { photo_issues: issues } : {}) };
}

/** Codes the hosting network uses for "unknown", anonymous proxies and the like: never a country to plan the weather for. */
const NOT_A_COUNTRY = new Set(['XX', 'T1', 'A1', 'A2', 'O1', 'EU', 'AP', 'ZZ']);

const asCountry = (code: string | null | undefined): string | null => {
  const upper = code?.trim().toUpperCase();
  return upper && /^[A-Z]{2}$/.test(upper) && !NOT_A_COUNTRY.has(upper) ? upper : null;
};

/**
 * The country the AI plans the weather and season for (AI client integration, Dec 2026), best first:
 * 1. the country the person chose in the app (Personal details), which always wins;
 * 2. the country of their internet connection, which Vercel adds to every request (x-vercel-ip-country), so nobody has to
 *    pick one and no location permission is needed; it is wrong behind a VPN, which is why the person's choice wins;
 * 3. the market (US).
 * Only the country is used: never a city, coordinates or the IP address itself.
 */
export function countryForWeather(chosen: string | null | undefined, connection: string | null | undefined, market: string): string {
  return asCountry(chosen) ?? asCountry(connection) ?? market;
}

/** The AI service reads at most this many shelf products. */
const AI_MAX_OWNED = 60;

export function toAiRequest(
  profile: ProfileContext,
  market: string,
  currency: string,
  requestId: string,
  scan: AiScan | null = null,
  country: string | null = null,
  /** A 10-minute link to the face photo, for the AI service to read every skin issue on it. */
  imageUrl: string | null = null,
): AiRecommendRequest {
  return {
    schema_version: AI_SCHEMA_VERSION,
    request_id: requestId,
    market,
    currency,
    profile: {
      age_range: profile.age_range,
      skin_type: profile.skin_type,
      concerns: profile.concerns,
      sensitivity_level: profile.sensitivity_level,
      primary_goal: profile.primary_goal,
      goal_codes: profile.goal_codes,
      current_routine: profile.routine_level,
      reaction_history: profile.reaction_history,
      reaction_details: profile.reaction_details,
      avoid_codes: profile.avoid_codes,
      monthly_budget: profile.budget_band,
      product_interests: profile.categories,
      owned_products: (profile.owned_products ?? []).slice(0, AI_MAX_OWNED),
    },
    scan: withPhoto(scanLevels(scan), imageUrl),
    environment: country ? { country } : null,
    limits: { max_products: AI_MAX_PRODUCTS, categories: aiCategories(profile.categories) },
  };
}

export interface AiPlanProduct extends RankedProduct {
  /** The AI service's "why it's picked" sentence. */
  explanation: string | null;
  /** Morning/evening, how often and cautions, from the AI service; null when it gave none. */
  guidance: PlanGuidance | null;
}

export interface PlanGuidance {
  periods: ('morning' | 'evening')[];
  frequency: string | null;
  cautions: string[];
  /** The AI's wellness line for this product, shown exactly as sent; left out when it sent none. */
  wellness_tip?: string | null;
}

/** The AI's routine advice for a product, with the product's own caution first and the person's after it. */
export function guidanceOf(product: AiProduct): PlanGuidance | null {
  const cautions = [...(product.cautions ? [product.cautions] : []), ...product.person_cautions];
  if (!product.routine && !cautions.length && !product.wellness_tip) {
    return null;
  }
  return {
    periods: product.routine?.periods ?? [],
    frequency: product.routine?.frequency ?? null,
    cautions,
    ...(product.wellness_tip ? { wellness_tip: product.wellness_tip } : {}),
  };
}

/** A wellness note as Clara keeps it: the AI's words, with its product ids turned into Clara's product ids. */
export interface PlanWellnessNote {
  concern_code: string;
  level: 'mild' | 'moderate' | 'high';
  source: 'questionnaire' | 'photo';
  note: string;
  habit: string | null;
  product_ids: string[];
}

export interface PlanWellnessSuggestion {
  topic: string;
  title: string;
  text: string;
  product_ids: string[];
}

export interface PlanWellness {
  intro: string | null;
  notes: PlanWellnessNote[];
  /** Suggestions beyond the findings (goals, everyday life, season); empty from older AI versions. */
  suggestions: PlanWellnessSuggestion[];
  reminder: string;
}

/**
 * The AI's wellness notes for the saved plan. Each note's products become Clara's product ids, keeping only products
 * the plan actually shows (in budget or best pick); a product Clara left out (out of stock, avoided) is dropped.
 */
export function wellnessForPlan(wellness: AiWellness | null, found: AiProduct[], saved: SavedProduct[], plan: Pick<AiPlan, 'products' | 'best'>): PlanWellness | null {
  if (!wellness) {
    return null;
  }
  const byKey = new Map(saved.map((item) => [item.key, item.product_id]));
  const shown = new Set([...plan.products, ...plan.best].map((item) => item.id));
  const idFor = new Map<string, string>();
  for (const product of found) {
    const id = byKey.get(productKey(product));
    if (id && shown.has(id) && !idFor.has(product.external_id)) {
      idFor.set(product.external_id, id);
    }
  }
  const ids = (externals: string[]) => [...new Set(externals.map((external) => idFor.get(external)).filter((id): id is string => !!id))];
  return {
    intro: wellness.intro,
    reminder: wellness.reminder,
    suggestions: wellness.suggestions.map((item) => ({ topic: item.topic, title: item.title, text: item.text, product_ids: ids(item.product_external_ids) })),
    notes: wellness.notes.map((note) => ({
      concern_code: note.concern_code,
      level: note.level,
      source: note.source,
      note: note.note,
      habit: note.habit,
      product_ids: ids(note.product_external_ids),
    })),
  };
}

export interface AiPlan extends Plan {
  products: AiPlanProduct[];
  best: AiPlanProduct[];
}

/**
 * The plan from the AI service's picks, in its order, after Clara's own safety rules. Whatever the AI says, a product
 * is left out when it is out of stock, contains something the person avoids, has unknown ingredients while they have an
 * avoid-list, or is a retinoid for someone under 18.
 */
export function planFromAi(found: AiProduct[], saved: SavedProduct[], profile: ProfileContext): AiPlan {
  const byKey = new Map(saved.map((item) => [item.key, item]));
  const limitations = new Set<string>();
  const eligible: AiPlanProduct[] = [];
  for (const product of found) {
    const row = byKey.get(productKey(product));
    if (!row) {
      continue;
    }
    if (!row.in_stock) {
      limitations.add('out_of_stock_removed');
      continue;
    }
    // A flag says the ingredient is there even when the full list is unknown, so it is checked first.
    const flagged = row.flagged_codes ?? [];
    if (flagged.some((code) => profile.avoid_codes.includes(code))) {
      limitations.add('avoided_ingredient_removed');
      continue;
    }
    if (profile.avoid_codes.length > 0 && row.restriction_codes === null) {
      limitations.add('ingredient_data_missing');
      continue;
    }
    const restrictions = [...new Set([...(row.restriction_codes ?? []), ...flagged])].sort();
    if (restrictions.some((code) => profile.avoid_codes.includes(code))) {
      limitations.add('avoided_ingredient_removed');
      continue;
    }
    if (profile.age_range === 'under_18' && restrictions.includes('retinol')) {
      limitations.add('under_18_active_removed');
      continue;
    }
    eligible.push({
      id: row.product_id,
      variant_id: row.variant_id,
      name: row.name,
      brand: row.brand,
      category_code: row.category_code,
      currency_code: row.currency_code,
      amount: Number(row.amount),
      text: '',
      ingredient_count: row.restriction_codes === null ? 0 : 1,
      restriction_codes: restrictions,
      rank: eligible.length + 1,
      score: 0,
      reason_codes: ['source:ai', ...product.reason_codes],
      explanation: product.reason,
      guidance: guidanceOf(product),
    });
  }
  for (const category of wantedCategories(profile.categories)) {
    if (!eligible.some((item) => item.category_code === category)) {
      limitations.add(`no_product_for_${category}`);
    }
  }
  // The AI's order is its ranking: each category's list is best first.
  const options = new Map<string, AiPlanProduct[]>();
  for (const product of eligible) {
    options.set(product.category_code, [...(options.get(product.category_code) ?? []), product]);
  }
  const ceiling = ceilingFor(profile.budget_band);
  const fit = fitToBudget(options, [...CATEGORY_ORDER], ceiling);
  budgetLimitations(fit).forEach((code) => limitations.add(code));
  // Within budget: the fitted routine first, then the AI's other picks that cost no more than the monthly budget.
  const inRoutine = new Set(fit.picks.map((item) => item.id));
  const extras = eligible.filter((item) => !inRoutine.has(item.id) && (ceiling === null || item.amount <= ceiling));
  return {
    products: ranked([...fit.picks, ...extras]),
    best: ranked(CATEGORY_ORDER.flatMap((category) => options.get(category)?.slice(0, 1) ?? [])),
    budget_ceiling: ceiling,
    limitations: [...limitations].sort(),
  };
}

/** The first pick of each category, in plan order: the products a routine is built from. */
export function routineProducts(products: RankedProduct[]): RankedProduct[] {
  const seen = new Set<string>();
  return products.filter((item) => !seen.has(item.category_code) && seen.add(item.category_code));
}

import { toCents } from '../pricing/pricing.js';
import {
  AI_CATEGORIES,
  AI_FREQUENCIES,
  AI_INGREDIENT_FLAGS,
  type AiCategory,
  type AiConfidence,
  type AiFrequency,
  type AiIngredientFlag,
  type AiProduct,
  type AiWellness,
  type AiWellnessNote,
  type AiWellnessSuggestion,
  type AiRecommendResponse,
  type AiRoutine,
  type AiSafety,
  type AiScanResult,
  type DroppedProduct,
} from './ai.types.js';

/**
 * Checks an AI service response against the v1 contract. Whatever the service sends is treated as untrusted: a product
 * that breaks a rule is dropped (and reported), the rest are kept. Throws only when the response as a whole is unusable.
 */

export class AiResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiResponseError';
  }
}

/** Older than this, a store price is treated as stale. */
export const STALE_PRICE_MS = 24 * 60 * 60 * 1000;
const MAX_PRODUCTS = 50;
const MAX_TEXT = 2000;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Trimmed text up to `max` characters, or null for anything that is not a non-empty string. */
function text(value: unknown, max = MAX_TEXT): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

const strings = (value: unknown, max = 200): string[] =>
  Array.isArray(value) ? value.map((item) => text(item, max)).filter((item): item is string => !!item) : [];

/** Store headings read along with the list ("Ingredients Water", "Inactive Ingredients: Glycerin") lose the heading. */
const withoutListLabel = (item: string) =>
  item.replace(/^(?:(?:full|active|inactive|other)\s+)?ingredients?(?:\s*[:\-\u2013]\s*|\s+|$)/i, '').trim();

function httpsUrl(value: unknown): string | null {
  const url = text(value, 2048);
  if (!url) {
    return null;
  }
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** "www.Target.com" -> "target.com"; null unless it looks like a domain. */
function domain(value: unknown): string | null {
  const raw = text(value, 255)?.toLowerCase().replace(/^www\./, '');
  return raw && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(raw) ? raw : null;
}

function money(value: unknown, currency: string): { amount: string; currency: string } | null {
  if (!isObject(value) || value.currency !== currency) {
    return null;
  }
  const amount = typeof value.amount === 'number' ? value.amount.toFixed(2) : text(value.amount, 20);
  try {
    return amount !== null ? { amount: (toCents(amount) / 100).toFixed(2), currency } : null;
  } catch {
    return null;
  }
}

function product(raw: unknown, currency: string, now: Date): AiProduct | string {
  if (!isObject(raw)) {
    return 'not an object';
  }
  const externalId = text(raw.external_id, 255);
  const retailer = isObject(raw.retailer) ? raw.retailer : {};
  const retailerName = text(retailer.name, 120);
  const retailerDomain = domain(retailer.domain);
  const url = httpsUrl(raw.url);
  const name = text(raw.name, 160);
  const brand = text(raw.brand, 160);
  const category = raw.category;
  const price = money(raw.price, currency);
  const checkedAt = typeof raw.checked_at === 'string' ? new Date(raw.checked_at) : null;

  if (!externalId) return 'missing external_id';
  if (!retailerName || !retailerDomain) return 'missing or invalid retailer';
  if (!url) return 'url must be https';
  if (!name || !brand) return 'missing name or brand';
  if (!AI_CATEGORIES.includes(category as AiCategory)) return `unknown category ${String(category)}`;
  if (!price) return `price missing or not in ${currency}`;
  if (typeof raw.in_stock !== 'boolean') return 'missing in_stock';
  if (!checkedAt || Number.isNaN(checkedAt.getTime())) return 'missing checked_at';
  if (checkedAt.getTime() > now.getTime() + 5 * 60 * 1000) return 'checked_at is in the future';
  if (now.getTime() - checkedAt.getTime() > STALE_PRICE_MS) return 'price is stale';

  const listed =
    raw.ingredients === null || raw.ingredients === undefined
      ? null
      : strings(raw.ingredients, 160)
          .map(withoutListLabel)
          .filter((item) => !!item);
  // A list holding pieces of JSON ("formula", [ ...) was read from page text, not a real label (QA B-06): unknown.
  const ingredients = listed?.some((item) => /["[\]{}]/.test(item)) ? null : listed;
  return {
    external_id: externalId,
    retailer: { name: retailerName, domain: retailerDomain },
    url,
    name,
    brand,
    category: category as AiCategory,
    price,
    compare_at_price: money(raw.compare_at_price, currency),
    // The service also says can_add_to_cart (Dec 2026); a product it says cannot be bought counts as out of stock.
    in_stock: raw.in_stock && raw.can_add_to_cart !== false,
    checked_at: checkedAt.toISOString(),
    image_url: httpsUrl(raw.image_url),
    // An empty list says nothing about the product, so it counts as unknown.
    ingredients: ingredients && ingredients.length > 0 ? ingredients : null,
    description: text(raw.description),
    how_to_use: text(raw.how_to_use),
    cautions: text(raw.cautions),
    concern_codes: strings(raw.concern_codes, 64),
    reason: text(raw.reason, 300),
    reason_codes: strings(raw.reason_codes, 64),
    routine: routine(raw.routine),
    person_cautions: strings(raw.person_cautions, 300).slice(0, 5),
    ingredient_flags: strings(raw.ingredient_flags, 32).filter((flag): flag is AiIngredientFlag =>
      (AI_INGREDIENT_FLAGS as readonly string[]).includes(flag),
    ),
    ingredient_flags_basis:
      raw.ingredient_flags_basis === 'ingredient_list' || raw.ingredient_flags_basis === 'name_and_description'
        ? raw.ingredient_flags_basis
        : null,
    wellness_tip: text(raw.wellness_tip, 300),
  };
}

/** The product's routine guidance, or null when it is missing or makes no sense (no part of the day). */
function routine(raw: unknown): AiRoutine | null {
  if (!isObject(raw)) {
    return null;
  }
  const periods = Array.isArray(raw.periods) ? [...new Set(raw.periods.filter((p): p is 'morning' | 'evening' => p === 'morning' || p === 'evening'))] : [];
  if (!periods.length) {
    return null;
  }
  const frequency = AI_FREQUENCIES.includes(raw.frequency as AiFrequency) ? (raw.frequency as AiFrequency) : null;
  return { periods, frequency };
}

/** Contract 4c. Anything but an explicit true means no referral. */
function safety(raw: unknown): AiSafety {
  if (!isObject(raw) || raw.refer_to_professional !== true) {
    return { refer_to_professional: false, reason: null };
  }
  return { refer_to_professional: true, reason: text(raw.reason, 300) };
}

const CONFIDENCE: AiConfidence[] = ['high', 'medium', 'low'];

export function parseAiResponse(
  body: unknown,
  currency: string,
  now: Date = new Date(),
): { response: AiRecommendResponse; dropped: DroppedProduct[] } {
  if (!isObject(body)) {
    throw new AiResponseError('Response is not a JSON object.');
  }
  const schemaVersion = text(body.schema_version, 16);
  if (!schemaVersion || !schemaVersion.startsWith('1.')) {
    throw new AiResponseError(`Unsupported schema_version ${String(body.schema_version)}.`);
  }
  if (!Array.isArray(body.products)) {
    throw new AiResponseError('products must be a list.');
  }
  const dropped: DroppedProduct[] = [];
  const kept: AiProduct[] = [];
  const seen = new Set<string>();
  body.products.slice(0, MAX_PRODUCTS).forEach((raw, index) => {
    const result = product(raw, currency, now);
    const id = isObject(raw) ? text(raw.external_id, 255) : null;
    if (typeof result === 'string') {
      dropped.push({ index, external_id: id, reason: result });
      return;
    }
    const key = `${result.retailer.domain}|${result.external_id}`;
    if (seen.has(key)) {
      dropped.push({ index, external_id: id, reason: 'duplicate' });
      return;
    }
    seen.add(key);
    kept.push(result);
  });
  return {
    response: {
      schema_version: schemaVersion,
      model_version: text(body.model_version, 64),
      confidence: CONFIDENCE.includes(body.confidence as AiConfidence) ? (body.confidence as AiConfidence) : 'low',
      // v1.1 puts the summary and the analysis' own limits inside `analysis`.
      summary: text(body.summary, 300) ?? (isObject(body.analysis) ? text(body.analysis.summary, 300) : null),
      limitations: [
        ...new Set([
          ...strings(body.limitations, 300),
          ...(isObject(body.analysis) ? strings(body.analysis.limitations, 300) : []),
        ]),
      ].slice(0, 10),
      products: kept,
      safety: safety(body.safety),
      scan_results: scanResults(isObject(body.analysis) ? body.analysis.scan_results : undefined),
      photo_issues: photoIssues(isObject(body.analysis) ? body.analysis.photo_issues : undefined),
      wellness: wellness(isObject(body.analysis) ? body.analysis.wellness : undefined),
    },
    dropped,
  };
}

/** The service's fallback reminder, used when a note list comes without one: notes are never shown without it. */
export const WELLNESS_REMINDER = 'Results vary from person to person. This is general skin wellness advice, not medical advice.';

const WELLNESS_LEVELS: AiWellnessNote['level'][] = ['mild', 'moderate', 'high'];

/** analysis.wellness, checked: notes need a known concern code, level and text; at most 6 notes, 3 products each. */
export function wellness(raw: unknown): AiWellness | null {
  if (!isObject(raw)) {
    return null;
  }
  const notes: AiWellnessNote[] = [];
  (Array.isArray(raw.notes) ? raw.notes : []).forEach((item) => {
    if (!isObject(item)) {
      return;
    }
    const code = text(item.concern_code, 64);
    const note = text(item.note, 600);
    const level = item.level as AiWellnessNote['level'];
    if (!code || !/^[a-z][a-z_]*$/.test(code) || !note || !WELLNESS_LEVELS.includes(level) || notes.some((found) => found.concern_code === code)) {
      return;
    }
    notes.push({
      concern_code: code,
      level,
      source: item.source === 'photo' ? 'photo' : 'questionnaire',
      note,
      habit: text(item.habit, 400),
      product_external_ids: [...new Set(strings(item.product_external_ids, 255))].slice(0, 3),
    });
  });
  const suggestions: AiWellnessSuggestion[] = [];
  (Array.isArray(raw.suggestions) ? raw.suggestions : []).forEach((item) => {
    if (!isObject(item)) {
      return;
    }
    const title = text(item.title, 120);
    const body = text(item.text, 600);
    const topic = text(item.topic, 32);
    if (!title || !body || suggestions.some((found) => found.title === title)) {
      return;
    }
    suggestions.push({
      topic: topic && /^[a-z][a-z_]*$/.test(topic) ? topic : 'general',
      title,
      text: body,
      product_external_ids: [...new Set(strings(item.product_external_ids, 255))].slice(0, 3),
    });
  });
  if (!notes.length && !suggestions.length) {
    return null;
  }
  return {
    intro: text(raw.intro, 400),
    notes: notes.slice(0, 6),
    suggestions: suggestions.slice(0, 6),
    reminder: text(raw.reminder, 300) ?? WELLNESS_REMINDER,
  };
}

/** analysis.photo_issues: short snake_case codes, once each, at most 10. */
export function photoIssues(raw: unknown): string[] {
  return [...new Set(strings(raw, 64).filter((code) => /^[a-z][a-z_]*$/.test(code)))].slice(0, 10);
}

const SCAN_RESULT_LEVELS: AiScanResult['level'][] = ['none', 'mild', 'moderate', 'high', 'unknown'];

/** analysis.scan_results, checked: a known level and a short code each, once per code, at most 12. */
export function scanResults(raw: unknown): AiScanResult[] {
  const out: AiScanResult[] = [];
  (Array.isArray(raw) ? raw : []).forEach(item => {
    if (!isObject(item)) {
      return;
    }
    const code = text(item.code, 64);
    const level = item.level as AiScanResult['level'];
    if (!code || !/^[a-z][a-z_]*$/.test(code) || !SCAN_RESULT_LEVELS.includes(level) || out.some(found => found.code === code)) {
      return;
    }
    out.push({ code, level, confidence: CONFIDENCE.includes(item.confidence as AiConfidence) ? (item.confidence as AiConfidence) : null });
  });
  return out.slice(0, 12);
}

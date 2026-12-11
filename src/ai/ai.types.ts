/** The AI service contract, v1 (docs/AI_SERVICE_CONTRACT.md). */

export const AI_SCHEMA_VERSION = '1.1';

export const AI_CATEGORIES = ['cleansers', 'serums', 'moisturizers', 'sunscreens', 'exfoliants', 'eye_care'] as const;
export type AiCategory = (typeof AI_CATEGORIES)[number];

export interface AiProfile {
  age_range: string | null;
  skin_type: string | null;
  concerns: string[];
  sensitivity_level: string | null;
  primary_goal: string | null;
  goal_codes: string[];
  current_routine: string | null;
  reaction_history: string | null;
  reaction_details: string | null;
  avoid_codes: string[];
  monthly_budget: string | null;
  product_interests: string[];
  /** Products the person already owns (their skincare shelf), so the AI skips steps they cover (contract 1.1). */
  owned_products?: AiOwnedProduct[];
}

/** A product on the person's shelf, as the AI service reads it. Only `name` is required. */
export interface AiOwnedProduct {
  name: string;
  brand: string | null;
  category: string | null;
}

/** Ingredients the AI flags on a product (contract 1.1). */
export const AI_INGREDIENT_FLAGS = ['fragrance', 'retinol', 'exfoliating_acid', 'essential_oil'] as const;
export type AiIngredientFlag = (typeof AI_INGREDIENT_FLAGS)[number];
/** ingredient_list: from the full list, so a missing flag means absent. name_and_description: a missing flag proves nothing. */
export type AiIngredientFlagsBasis = 'ingredient_list' | 'name_and_description';

/** What the phone read from a face scan (contract section 6, option 1). The photo itself never leaves the phone. */
export interface AiScan {
  source: 'on_device';
  captured_at: string;
  findings: { feature: string; level: string; score: number | null }[];
  photo_issues: string[];
  /** A continuous scan's photos (front, sides, up, down), each with its own findings (AI layer, Dec 2026). */
  frames?: AiScanFrameInput[];
  /** Storage key of the face photo the app uploaded for the AI to read (analysis/<user>/<id>.jpg). Never sent to the AI. */
  photo_key?: string;
  /**
   * What the AI read from this same scan's photo earlier, sent back by the app when the plan is built again without the
   * photo (it was deleted after that one reading), for example after the person changes their goals. Never sent to the AI
   * as is: it keeps the plan's findings and doctor advice, and its found issues are added to the concerns.
   */
  photo_reading?: AiPhotoReading;
}

/** An earlier reading of the scan photo by the AI service: its findings and whether it advised seeing a professional. */
export interface AiPhotoReading {
  scan_results: AiScanResult[];
  refer_to_professional: boolean;
  reason: string | null;
}

/** One photo of a continuous scan, as the app sends it. */
export interface AiScanFrameInput {
  angle: AiFrameAngle;
  findings: { feature: string; level: string; score: number | null }[];
  photo_issues: string[];
}

export const AI_FRAME_ANGLES = ['front', 'left', 'right', 'up', 'down'] as const;
export type AiFrameAngle = (typeof AI_FRAME_ANGLES)[number];

/** One frame in the AI service's shape: its angle, the levels read from it, and what was wrong with the capture. */
export type AiScanFrame = { angle: AiFrameAngle } & Partial<Record<'redness' | 'shine' | 'darkCircles' | 'blemishes', string>> & {
  photo_issues?: string[];
};

/** The scan as the AI service reads it (handover v1.1): one level per feature, sent only when all four were read. */
export type AiScanLevels = Record<'redness' | 'shine' | 'darkCircles' | 'blemishes', string> & {
  /** Problems with the photo, in the AI service's words (eyes_covered, low_light...); left out when the photo was fine. */
  photo_issues?: string[];
};

/**
 * The face photo for the AI service to read (extended scan, contract 1.1): a signed link valid for 10 minutes. With it the
 * service judges every skin issue it knows (blackheads, pores, fine lines, patchy pigmentation and the rest), not only the
 * four the phone measures. The service must not keep or train on the photo.
 */
export interface AiScanPhoto {
  image_url?: string;
}

/** Where the person is, so the AI allows for the weather and season (client integration, Dec 2026). Country is enough. */
export interface AiEnvironment {
  /** ISO 3166 two-letter code, e.g. "US", "PK". */
  country: string;
}

export interface AiRecommendRequest {
  schema_version: string;
  request_id: string;
  market: string;
  currency: string;
  profile: AiProfile;
  /** The newest face scan's levels when the app sent all four, otherwise null (questionnaire only). */
  /** One set of levels (a single photo), or `frames` (a continuous scan the service combines into one result). */
  scan: ((AiScanLevels | { frames: AiScanFrame[] }) & AiScanPhoto) | AiScanPhoto | null;
  /** Where the person is (at least the country), so the AI allows for the weather and season. */
  environment: AiEnvironment | null;
  limits: { max_products: number; categories: string[] };
}

/** A product as Clara keeps it after checking the response. */
export interface AiProduct {
  external_id: string;
  retailer: { name: string; domain: string };
  url: string;
  name: string;
  brand: string;
  category: AiCategory;
  price: { amount: string; currency: string };
  compare_at_price: { amount: string; currency: string } | null;
  in_stock: boolean;
  checked_at: string;
  image_url: string | null;
  ingredients: string[] | null;
  description: string | null;
  how_to_use: string | null;
  cautions: string | null;
  concern_codes: string[];
  reason: string | null;
  reason_codes: string[];
  /** Morning/evening and how often (contract 4b); null when the AI did not say. */
  routine: AiRoutine | null;
  /** Cautions for this person (contract 4b), e.g. "Contains fragrance; you said fragrance stings." */
  person_cautions: string[];
  ingredient_flags: AiIngredientFlag[];
  /** Null when the AI service did not say (older contract). */
  ingredient_flags_basis: AiIngredientFlagsBasis | null;
  /** One short wellness line about what steady use can help support (products[].wellness_tip); null when none. */
  wellness_tip: string | null;
}

/** One product from POST /v1/product-check (contract 1.1). */
export interface AiProductCheck {
  external_id: string;
  status: 'ok' | 'out_of_stock' | 'not_found';
  price: { amount: string; currency: string } | null;
  in_stock: boolean;
  url: string | null;
}

export const AI_FREQUENCIES = ['daily', 'alternate_days', '2_3_per_week', 'weekly'] as const;
export type AiFrequency = (typeof AI_FREQUENCIES)[number];
export interface AiRoutine {
  periods: ('morning' | 'evening')[];
  frequency: AiFrequency | null;
}

/** Contract 4c: when true, Clara shows advice to see a professional above the products. */
export interface AiSafety {
  refer_to_professional: boolean;
  reason: string | null;
}

export type AiConfidence = 'high' | 'medium' | 'low';

/**
 * One thing the face scan assessed, as the AI service reports it (analysis.scan_results, AI layer Dec 2026). "none" is
 * "not seen"; "unknown" is "could not tell" (eyes covered, say), which the app shows as "not assessed", never a finding.
 */
export interface AiScanResult {
  code: string;
  level: 'none' | 'mild' | 'moderate' | 'high' | 'unknown';
  confidence: AiConfidence | null;
}

export interface AiRecommendResponse {
  schema_version: string;
  model_version: string | null;
  confidence: AiConfidence;
  summary: string | null;
  limitations: string[];
  products: AiProduct[];
  safety: AiSafety;
  /** What the scan assessed; empty when no scan was used (the service leaves the field out). */
  scan_results: AiScanResult[];
  /** The service's own photo problems (analysis.photo_issues): heavy_filter_or_makeup, blurry, low_light, face_too_far... */
  photo_issues: string[];
  /** Wellness notes per main concern (analysis.wellness, contract v1.1); null when the service sent none. */
  wellness: AiWellness | null;
}

/** One wellness note: what was noted for a concern, one everyday habit, and the picked products that go with it. */
export interface AiWellnessNote {
  concern_code: string;
  level: 'mild' | 'moderate' | 'high';
  /** Who found it: the person's own answers or the photo scan. */
  source: 'questionnaire' | 'photo';
  note: string;
  habit: string | null;
  product_external_ids: string[];
}

/** analysis.wellness. The words are shown exactly as received, and the reminder always with the notes. */
/** A wellness suggestion beyond the findings (AI layer: analysis.wellness.suggestions): goals, everyday life, season. */
export interface AiWellnessSuggestion {
  topic: string;
  title: string;
  text: string;
  product_external_ids: string[];
}

export interface AiWellness {
  intro: string | null;
  notes: AiWellnessNote[];
  suggestions: AiWellnessSuggestion[];
  reminder: string;
}

/** A product the response contained but Clara did not keep, and why. */
export interface DroppedProduct {
  index: number;
  external_id: string | null;
  reason: string;
}

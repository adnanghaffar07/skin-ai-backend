import type { Product, ProductCategory } from '../data/products';
import type { Concern, SkinProfile } from './skinProfile';
import type { ScanResult } from '../api/endpoints';
import { blockedAreas, phoneIdOf, trustedResults } from '../analysis/scanCards';

/** What each reading from a photo points to. */
const METRIC_CONCERN: Record<string, Concern> = {
  redness: 'redness',
  shine: 'oiliness',
  darkCircles: 'dark-spots',
  blemishes: 'acne',
  // What the AI read from the photo (analysis.scan_results), every issue it knows, not only the phone's four.
  redness_sensitivity: 'redness',
  oiliness: 'oiliness',
  oiliness_shine: 'oiliness',
  acne_breakouts: 'acne',
  comedones: 'acne',
  enlarged_pores: 'oiliness',
  dark_spots: 'dark-spots',
  patchy_pigmentation: 'dark-spots',
  dark_circles: 'dark-spots',
  uneven_texture: 'texture',
  dryness_dehydration: 'dryness',
  fine_lines: 'fine-lines',
};

/**
 * The findings every screen uses: what the AI read from the photo, with the phone's readings only for areas the AI did not
 * read. The AI's results come with the plan built from the newest scan. "unknown" and low-confidence results count as not
 * read. AI codes for the phone's four (redness, shine, dark circles, blemishes) take the phone's id, so each area is
 * listed once and the AI's level wins, the same rule as the scan result tiles (analysis/scanCards).
 */
export function withAiFindings(readings: Readings, aiResults: ScanResult[] | null | undefined): Readings {
  const ai = trustedResults(aiResults).map(result => ({ id: phoneIdOf(result.code), level: result.level }));
  // Areas the AI could not check drop out: the phone's reading of them is not used either.
  const blocked = blockedAreas(aiResults);
  if (!ai.length && !blocked.size) {
    return readings;
  }
  const covered = new Set(ai.map(reading => reading.id));
  return [...readings.filter(reading => !covered.has(reading.id) && !blocked.has(reading.id)), ...ai];
}
/**
 * Scan leads, answers support (AI layer, Dec 2026): what the photo saw outweighs what was answered about the same thing.
 * "none" is a reading too: the scan looked and saw nothing, so the answer about it counts for less.
 */
const LEVEL_WEIGHT: Record<string, number> = { none: 0, mild: 2.5, moderate: 4, high: 5.5 };
const STRONG = ['retinol', 'acids'];
const IRRITANTS = ['fragrance', 'essential-oils'];
const SOLD_OUT = 100;
/** Steps every routine has; the shop always offers one of each. */
const ESSENTIAL: ProductCategory[] = ['Cleanser', 'Moisturizer', 'Sunscreen'];

// A product with no price in this market is never left out for budget.
const priceOf = (product: Product) => (product.price ? product.amount : 0);

export type Readings = { id: string; level: string }[];

export type Recommendation = {
  /** Every product the person should see, best match first. */
  ordered: Product[];
  /** Products that fit what the scan and the answers say. */
  forYou: Set<string>;
  /** How many products were left out (an ingredient they avoid or a type they did not ask for). Over-budget ones are not counted: they are in `aboveBudget`. */
  hidden: number;
  /**
   * Good matches that cost more than the monthly budget, best first: shown under the budget picks as "above your budget".
   * Empty with no budget, or with `showAll` (which puts everything in `ordered`).
   */
  aboveBudget: Product[];
};

/**
 * Puts the catalogue in order for one person.
 * Points come from three places: what the photo found (stronger finding, more points), what they said in the questionnaire
 * (concerns, goal, skin type), and what to hold back (strong actives for sensitive skin or under 18, irritants after a reaction).
 * Products with an ingredient they avoid, or of a kind they did not ask for, are left out unless `showAll`. Products above
 * the monthly budget are not dropped: they come back separately in `aboveBudget`, best first.
 */
export function recommend(products: Product[], profile: SkinProfile, readings: Readings = [], showAll = false): Recommendation {
  // Concerns the photo assessed, with how strongly it saw them (0 when it looked and saw nothing).
  const fromPhoto = new Map<Concern, number>();
  readings.forEach(reading => {
    const concern = METRIC_CONCERN[reading.id];
    const weight = LEVEL_WEIGHT[reading.level];
    if (concern && weight !== undefined) {
      fromPhoto.set(concern, Math.max(fromPhoto.get(concern) ?? 0, weight));
    }
  });
  const rednessSeen = (fromPhoto.get('redness') ?? 0) > 0;
  const typeConcern: Concern | undefined = profile.skinType === 'dry' ? 'dryness' : profile.skinType === 'oily' ? 'oiliness' : undefined;

  const scored = products.map((product, index) => {
    let fit = 0;
    (product.helpsWith ?? []).forEach(concern => {
      const seen = fromPhoto.get(concern);
      fit += seen ?? 0;
      // The questionnaire fills what the photo cannot see; where the photo did look, the answer only supports it.
      fit += profile.concerns.includes(concern) ? (seen === undefined ? 2 : 1) : 0;
      fit += profile.goals.includes(concern) ? 1.5 : 0;
      fit += typeConcern === concern ? 1 : 0;
      fit += profile.sensitivity === 'very' && concern === 'redness' ? 1 : 0;
    });
    let penalty = 0;
    const contains = product.contains ?? [];
    if (contains.some(item => STRONG.includes(item))) {
      penalty += profile.sensitivity === 'very' ? 3 : profile.sensitivity === 'sometimes' ? 1.5 : 0;
      penalty += profile.ageBand === 'under-18' ? 3 : 0;
    }
    // Fragrance and essential oils are held back after an unexplained reaction, for very sensitive skin, and when the
    // scan saw redness: the redness advice says to go fragrance-free, so such a product is never "For you" then.
    if (contains.some(item => IRRITANTS.includes(item)) && (profile.unsureReaction || profile.sensitivity === 'very' || rednessSeen)) {
      penalty += 2;
    }
    // A product the store has sold out of goes to the end and is never "For you" or a routine pick: it cannot be ordered.
    if (product.inStock === false) {
      penalty += SOLD_OUT;
    }
    return { product, index, fit, penalty, net: fit - penalty };
  });

  const hide = (product: Product) =>
    (product.contains ?? []).some(item => profile.avoid.includes(item)) ||
    (profile.interests !== undefined && !(product.interest && profile.interests.includes(product.interest)));
  const overBudget = (product: Product) => profile.budgetCeiling !== undefined && priceOf(product) > profile.budgetCeiling;
  const best = (a: (typeof scored)[number], b: (typeof scored)[number]) => b.net - a.net || a.index - b.index;

  // With "show all" the products that would have been left out come back, but at the end and never marked "For you".
  const leftOut = new Set(scored.filter(item => hide(item.product)).map(item => item.product.id));
  const shown = showAll ? scored.map(item => (leftOut.has(item.product.id) ? { ...item, fit: 0, net: item.net - 1000 } : item)) : scored.filter(item => !leftOut.has(item.product.id));
  const kept = (showAll ? shown : shown.filter(item => !overBudget(item.product))).sort(best);
  // Above budget: real matches, so the section reads as "better for your skin, if you want to spend more". Also the best
  // choice for an essential step (cleanser, moisturizer, sunscreen) when nothing within the budget covers it, so the
  // shop never hides a step the routine needs.
  const candidates = showAll ? [] : shown.filter(item => overBudget(item.product));
  const matched = candidates.filter(item => item.fit > 0 && item.net > 0).sort(best);
  const has = (list: typeof scored, category: ProductCategory) => list.some(item => item.product.category === category);
  // One per missing step: nothing to hold back, the closest match, then the cheapest.
  const fillers = ESSENTIAL.filter(category => !has(kept, category) && !has(matched, category)).flatMap(category =>
    candidates
      .filter(item => item.product.category === category && item.penalty === 0)
      .sort((a, b) => b.net - a.net || priceOf(a.product) - priceOf(b.product))
      .slice(0, 1),
  );
  const above = [...matched, ...fillers];

  return {
    ordered: kept.map(item => item.product),
    // "For you" only when it matches and nothing about it needs holding back for this person (a strong active under 18
    // or with sensitive skin, an irritant after a reaction).
    forYou: new Set([...kept, ...above].filter(item => item.fit > 0 && item.penalty === 0).map(item => item.product.id)),
    hidden: showAll ? 0 : leftOut.size,
    aboveBudget: above.map(item => item.product),
  };
}

/** Scan levels that count as the scan having seen something. */
const FOUND_LEVELS = ['mild', 'moderate', 'high'];

/** The concerns the latest scan actually showed (mild or more). */
export function scanConcerns(readings: Readings = []): Concern[] {
  return [...new Set(readings.filter(reading => FOUND_LEVELS.includes(reading.level)).flatMap(reading => METRIC_CONCERN[reading.id] ?? []))];
}

const CONCERN_WORDS: Record<Concern, string> = {
  acne: 'breakouts',
  'dark-spots': 'dark spots',
  dryness: 'dryness',
  'fine-lines': 'fine lines',
  redness: 'redness',
  texture: 'uneven texture',
  oiliness: 'shine',
};

/** Dark circles count as a dark-spots match for products, but are named as what the scan saw. */
const DARK_CIRCLES = ['darkCircles', 'dark_circles'];
const readingWords = (id: string, concern: Concern) => (DARK_CIRCLES.includes(id) ? 'dark circles' : CONCERN_WORDS[concern]);

const INGREDIENT_WORDS: Record<string, string> = { fragrance: 'fragrance', retinol: 'retinol', acids: 'exfoliating acids', 'essential-oils': 'essential oils' };

const LEVEL_RANK: Record<string, number> = { high: 0, moderate: 1, mild: 2 };

/**
 * What on this person's skin the product is for, as short names ("Redness", "Uneven texture"): the scan's findings it
 * helps with, strongest first, then concerns they told us about. Empty when it matches none. Like `explain`, a product
 * with fragrance or essential oils is never shown as for redness.
 */
export function forYourSkin(product: Product, profile: SkinProfile, readings: Readings = []): string[] {
  const helps = product.helpsWith ?? [];
  const irritating = (product.contains ?? []).some(item => IRRITANTS.includes(item));
  const fits = (concern: Concern | undefined): concern is Concern => !!concern && helps.includes(concern) && !(concern === 'redness' && irritating);
  const fromScan = [...readings]
    .filter(reading => FOUND_LEVELS.includes(reading.level))
    .sort((a, b) => (LEVEL_RANK[a.level] ?? 3) - (LEVEL_RANK[b.level] ?? 3))
    .filter(reading => fits(METRIC_CONCERN[reading.id]))
    .map(reading => ({ concern: METRIC_CONCERN[reading.id], words: readingWords(reading.id, METRIC_CONCERN[reading.id]) }));
  const told = profile.concerns.filter(fits).map(concern => ({ concern, words: CONCERN_WORDS[concern] }));
  const seen = new Set<string>();
  return [...fromScan, ...told]
    .filter(item => {
      // One line per area: dark spots from the answers do not repeat dark circles the scan saw, nor the other way round.
      const key = item.words;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .map(item => item.words.charAt(0).toUpperCase() + item.words.slice(1));
}

export type Explanation = {
  /** Why it suits this person, one short line each; empty when nothing in particular matches. */
  reasons: string[];
  /** Things to watch for this person in particular (on top of the product's own cautions). */
  cautions: string[];
};

/**
 * Why a product is (or is not) a good fit, in plain words, from the same rules `recommend` uses. Never a medical claim:
 * it only repeats what the person told us and what the product says it is for.
 */
export function explain(product: Product, profile: SkinProfile, readings: Readings = []): Explanation {
  const helps = product.helpsWith ?? [];
  const contains = product.contains ?? [];
  const reasons: string[] = [];
  // Only what the scan actually found (mild or more): a reading of "none" or "unavailable" is not something it showed.
  // A product with fragrance or essential oils is not offered "for" redness: the redness advice says to avoid them, and
  // the caution below says so (QA: the page gave "Your scan showed some redness" as the reason, then warned against it).
  const irritating = contains.some(item => IRRITANTS.includes(item));
  const fromPhoto = readings
    .filter(reading => FOUND_LEVELS.includes(reading.level))
    .filter(reading => {
      const concern = METRIC_CONCERN[reading.id];
      return !!concern && helps.includes(concern) && !(concern === 'redness' && irritating);
    })
    .map(reading => readingWords(reading.id, METRIC_CONCERN[reading.id]));
  const concerns = helps.filter(concern => profile.concerns.includes(concern));
  const goals = helps.filter(concern => profile.goals.includes(concern) && !concerns.includes(concern));
  if (concerns.length) {
    reasons.push(`Made for ${concerns.map(concern => CONCERN_WORDS[concern]).join(' and ')}, which you said is a concern.`);
  }
  if (goals.length) {
    reasons.push(`Supports your goal: less ${goals.map(concern => CONCERN_WORDS[concern]).join(' and ')}.`);
  }
  if (fromPhoto.length) {
    reasons.push(`Your scan showed some ${[...new Set(fromPhoto)].join(' and ')}.`);
  }
  if (profile.budgetCeiling !== undefined && product.price && product.amount <= profile.budgetCeiling) {
    reasons.push('Fits the budget you chose.');
  }

  const cautions: string[] = [];
  const avoided = contains.filter(item => profile.avoid.includes(item));
  if (avoided.length) {
    cautions.push(`Contains ${avoided.map(item => INGREDIENT_WORDS[item] ?? item).join(' and ')}, which you asked to avoid.`);
  }
  const strong = contains.filter(item => STRONG.includes(item));
  if (strong.length && profile.ageBand === 'under-18') {
    cautions.push(`Contains ${strong.map(item => INGREDIENT_WORDS[item]).join(' and ')}. Strong actives are best skipped under 18.`);
  } else if (strong.length && (profile.sensitivity === 'very' || profile.sensitivity === 'sometimes')) {
    cautions.push(`Contains ${strong.map(item => INGREDIENT_WORDS[item]).join(' and ')}. With sensitive skin, start once or twice a week and patch test first.`);
  }
  const irritants = contains.filter(item => IRRITANTS.includes(item) && !avoided.includes(item));
  const rednessSeen = readings.some(reading => reading.id === 'redness' && FOUND_LEVELS.includes(reading.level));
  if (irritants.length && profile.unsureReaction) {
    cautions.push(`Contains ${irritants.map(item => INGREDIENT_WORDS[item]).join(' and ')}, a common cause of reactions. Patch test first.`);
  } else if (irritants.length && (rednessSeen || profile.sensitivity === 'very')) {
    // Matches the redness advice ("consider fragrance-free"), so the page never praises what that advice warns about.
    cautions.push(`Contains ${irritants.map(item => INGREDIENT_WORDS[item]).join(' and ')}. ${rednessSeen ? 'Your scan showed some redness, so a fragrance-free option is gentler.' : 'With very sensitive skin, a fragrance-free option is gentler.'}`);
  }
  return { reasons, cautions };
}

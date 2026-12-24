import type { Product, ProductCategory } from '../data/products';
import { explain, type Readings } from './recommend';
import type { SkinProfile } from './skinProfile';

/**
 * Screen 07 of the onboarding spec ("Personalized skincare routine"): show frequency, explain each recommendation,
 * highlight ingredient cautions and offer simple substitutes. This works those out for one routine step, from the
 * product's own ingredient tags and the person's answers only. No medical claims and no invented scores (Screen 04 rules).
 */

export type StepKey = 'cleanser' | 'serum' | 'barrier' | 'spf';

export type StepGuide = {
  /** The product picked for the step; undefined when the shop has none that fits. */
  pick?: Product;
  /** Short line for the routine row, e.g. "Morning and evening · 1 min". */
  rowMeta: string;
  /** How often, in a sentence, for the step's screen. */
  frequency: string;
  /** Why this product was picked for this person. Never empty. */
  reasons: string[];
  /** What to watch for with this product, for this person. Empty when there is nothing particular. */
  cautions: string[];
  /** A simple alternative for the same step, or undefined when the catalogue has none. */
  substitute?: { product: Product; why: string };
};

const STEP_NOUN: Record<StepKey, string> = { cleanser: 'cleanser', serum: 'serum', barrier: 'moisturizer', spf: 'sunscreen' };
/** What each step does, said when a product matches no particular concern of the person (only the budget, say). */
const STEP_ROLE: Record<StepKey, string> = {
  cleanser: 'Every routine starts with a gentle cleanse, morning and evening.',
  serum: 'The serum is the step that targets your main concern.',
  barrier: 'A moisturizer keeps your skin comfortable and helps it hold on to water.',
  spf: 'Daily sunscreen is the step that protects your skin from the sun.',
};
const STRONG = ['retinol', 'acids'];
const IRRITANTS = ['fragrance', 'essential-oils'];

/** How often to use a step's product. Strong actives start slowly; sunscreen is every morning. */
export function frequencyFor(key: StepKey, product: Product | undefined, sensitive: boolean): { rowMeta: string; frequency: string } {
  const contains = product?.contains ?? [];
  if (key === 'spf') {
    return { rowMeta: 'Every morning · reapply outdoors', frequency: 'Every morning as the last step. Reapply every 2 hours when you are outdoors.' };
  }
  if (contains.includes('retinol')) {
    return {
      rowMeta: 'Evenings · start 2–3 nights a week',
      frequency: `Evenings only. Start 2–3 nights a week${sensitive ? ' (once a week for sensitive skin)' : ''} and build up as your skin gets used to it.`,
    };
  }
  if (contains.includes('acids')) {
    return key === 'cleanser'
      ? { rowMeta: 'Once a day to start', frequency: 'Start once a day. Use it morning and evening only if your skin stays comfortable.' }
      : { rowMeta: '2–3 times a week to start', frequency: 'Start 2–3 times a week and build up if your skin stays comfortable.' };
  }
  switch (key) {
    case 'cleanser':
      return { rowMeta: 'Morning and evening · 1 min', frequency: 'Morning and evening, about a minute each time.' };
    case 'serum':
      return { rowMeta: 'Once a day · a few drops', frequency: 'Once a day, a few drops on clean skin before moisturizer.' };
    case 'barrier':
      // The routine has the moisturizer in the evening; in the morning sunscreen is the last step.
      return { rowMeta: 'Every evening', frequency: 'Every evening after cleansing (and after serum when you use one). If your skin feels dry, use it in the morning too, before sunscreen.' };
  }
}

/** Ingredient cautions for this product: the person-specific ones from `explain`, plus the everyday ones for strong actives. */
export function cautionsFor(product: Product, profile: SkinProfile, readings: Readings = []): string[] {
  const contains = product.contains ?? [];
  const cautions = [...explain(product, profile, readings).cautions];
  if (contains.includes('retinol')) {
    cautions.push('Contains retinol: use sunscreen every day, and do not use it on the same night as an exfoliating acid.');
  } else if (contains.includes('acids')) {
    cautions.push('Contains exfoliating acids: use sunscreen every day, and avoid broken or irritated skin.');
  }
  if (contains.includes('fragrance') && (profile.sensitivity === 'very' || profile.sensitivity === 'sometimes') && !cautions.some(line => line.includes('fragrance'))) {
    cautions.push('Contains fragrance, which can bother sensitive skin. Patch test it first.');
  }
  return cautions;
}

const harsh = (product: Product) => (product.contains ?? []).some(item => STRONG.includes(item) || IRRITANTS.includes(item));

/**
 * One simple alternative for the step: from the same ranked list the pick came from (best match first, avoided
 * ingredients already left out). Prefers a gentler one when the pick has a strong active or fragrance, otherwise a
 * cheaper one, otherwise the next best match. Anything above the budget is left out when there is a budget.
 */
export function substituteFor(pick: Product, options: Product[], budgetCeiling?: number): StepGuide['substitute'] {
  const others = options.filter(item => item.id !== pick.id && (budgetCeiling === undefined || !item.price || item.amount <= budgetCeiling));
  if (others.length === 0) {
    return undefined;
  }
  if (harsh(pick)) {
    const gentler = others.find(item => !harsh(item));
    if (gentler) {
      return { product: gentler, why: 'A gentler option without strong actives or fragrance.' };
    }
  }
  const cheaper = pick.price ? others.find(item => item.price && item.amount < pick.amount) : undefined;
  if (cheaper) {
    return { product: cheaper, why: `A lower-priced option (${cheaper.price} instead of ${pick.price}).` };
  }
  return { product: others[0], why: 'Another good match for your answers.' };
}

/** Everything the routine shows for one step with a product. */
export function guideFor(
  key: StepKey,
  pick: Product | undefined,
  options: Product[],
  profile: SkinProfile,
  readings: Readings = [],
): StepGuide {
  const sensitive = profile.sensitivity === 'very' || profile.sensitivity === 'sometimes';
  const { rowMeta, frequency } = frequencyFor(key, pick, sensitive);
  if (!pick) {
    return {
      rowMeta,
      frequency,
      reasons: [`No ${STEP_NOUN[key]} in the shop matches your answers yet, so any gentle ${STEP_NOUN[key]} you already own works for this step.`],
      cautions: [],
    };
  }
  const { reasons } = explain(pick, profile, readings);
  // "Fits the budget" alone does not explain the pick, so say what the step is for as well.
  const personal = reasons.filter(line => !line.startsWith('Fits the budget'));
  return {
    pick,
    rowMeta,
    frequency,
    reasons: personal.length ? reasons : [STEP_ROLE[key], ...reasons],
    cautions: cautionsFor(pick, profile, readings),
    substitute: substituteFor(pick, options, profile.budgetCeiling),
  };
}

/** A step left out of today's routine, with what it would take to add it (Screen 07: "missing items"). */
export type MissingStep = {
  key: StepKey;
  category: ProductCategory;
  /** Why it is not in the routine. */
  reason: string;
  /** The best product for it, when the shop has one (it may be above the budget). */
  suggestion?: Product;
};

const FREQUENCY: Record<string, string> = {
  daily: 'Every day',
  alternate_days: 'Every other day',
  '2_3_per_week': 'Two or three times a week',
  weekly: 'Once a week',
};

/** A step's guide with the AI service's advice for its product: how often and when, and its cautions first. */
export function withAdvice(guide: StepGuide, advice: { periods: string[]; frequency: string | null; cautions: string[] }): StepGuide {
  const when = advice.periods.includes('morning') && advice.periods.includes('evening') ? 'morning and evening' : advice.periods.includes('evening') ? 'in the evening' : advice.periods.includes('morning') ? 'in the morning' : null;
  const how = advice.frequency ? FREQUENCY[advice.frequency] : undefined;
  const frequency = how && when ? `${how}, ${when}.` : how ? `${how}.` : when ? `Use it ${when}.` : guide.frequency;
  const cautions = [...new Set([...advice.cautions, ...guide.cautions])];
  return { ...guide, frequency, cautions };
}

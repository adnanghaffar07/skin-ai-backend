import { useMemo } from 'react';
import type { Product, ProductCategory } from '../data/products';
import { productDetails, routine, RoutineStep } from '../data/routine';
import { useCatalog } from '../store/CatalogContext';
import { usePlan } from '../store/PlanContext';
import { useFindings } from '../hooks/useFindings';
import { byCategory, fitToBudget } from './budget';
import { routineSubtitle } from './plans';
import { recommend } from './recommend';
import { rankByPlan } from './serverPlan';
import { guideFor, MissingStep, StepGuide, StepKey, withAdvice } from './stepGuide';
import { useSkinProfile } from './useSkinProfile';
import { STEP_CATEGORY } from './stepCategory';
import { useShelf } from '../hooks/useShelf';
import { shelfCategoryOf } from './shelfCategories';

/** The product kinds the routine's steps use, in routine order. */
const ROUTINE_CATEGORIES: ProductCategory[] = ['Cleanser', 'Serum', 'Moisturizer', 'Sunscreen'];
/** Which product kind each step's "How to use" card is about. */

export type RoutineBudget = {
  /** The monthly budget from the questionnaire; undefined when there is none. */
  ceiling?: number;
  /** What the routine's products cost together. */
  total: number;
  /** Even the cheapest products for the essential steps cost more than the budget. */
  over: boolean;
  /** Steps left out to stay within budget (the serum, at most). */
  dropped: ProductCategory[];
  /** Steps covered by products on the person's shelf, which cost nothing this month and are not in `total`. */
  owned: ProductCategory[];
  /** The best product for each step regardless of price, when that routine costs more than the budget. */
  best?: { picks: Product[]; total: number };
};

/**
 * The routine, with a product for each step chosen for this person: the best matches for their scan and answers that fit
 * their monthly budget together. Also the best routine regardless of price, shown underneath when it costs more.
 * The steps keep their ids, so ticks, progress and the Home checklist are not affected. A step left out to fit the
 * budget is not in `steps`.
 */
export function useRoutinePlan() {
  const profile = useSkinProfile();
  const { products } = useCatalog();
  const { latest, readings } = useFindings();
  const { plan: serverPlan } = usePlan();
  const { shelf } = useShelf();
  // Screen 07: products the person already owns are left out of what the routine costs.
  const ownedKey = ROUTINE_CATEGORIES.filter(category => shelf.some(item => item.category_code === shelfCategoryOf(category))).join(',');
  return useMemo(() => {
    const owned = (ownedKey ? ownedKey.split(',') : []) as ProductCategory[];
    // Ranked without the budget (but still without avoided ingredients), so both routines come from the same list.
    const { ordered: own } = recommend(products, { ...profile, budgetCeiling: undefined }, readings);
    // Signed in with a plan saved on the server: its picks lead each category (see rankByPlan).
    const ordered = rankByPlan(own, serverPlan);
    const options = byCategory(ordered);
    const fit = fitToBudget(options, ROUTINE_CATEGORIES, profile.budgetCeiling, owned);
    const bestPicks = ROUTINE_CATEGORIES.flatMap(category => options.get(category)?.slice(0, 1) ?? []);
    const bestTotal = bestPicks.filter(item => !owned.includes(item.category)).reduce((sum, item) => sum + item.amount, 0);
    const chosen = new Map(fit.picks.map(product => [product.category, product]));

    // A step with no product keeps its generic name ("A gentle cleanser") rather than inventing one.
    const nameFor = (key: string): string | undefined => {
      const category = STEP_CATEGORY[key];
      if (!category) {
        return undefined;
      }
      return chosen.get(category)?.name;
    };
    // A step whose product was left out to fit the budget is not part of today's routine (the budget card says so).
    const dropped = (step: RoutineStep) => !!step.detail && fit.dropped.includes(STEP_CATEGORY[step.detail]);
    // Screen 07: each step shows how often, why this product, what to watch for, and a simple substitute.
    const guides: Record<string, StepGuide> = {};
    const guideOf = (key: StepKey) => {
      const category = STEP_CATEGORY[key];
      const guide = guideFor(key, chosen.get(category), options.get(category) ?? [], profile, readings);
      // The AI service's own advice for this product, when the plan has it: how often wins, and its cautions come first.
      const item = serverPlan?.products.find(entry => entry.product_id === guide.pick?.id);
      const withReason = item?.explanation ? { ...guide, reasons: [item.explanation, ...guide.reasons.filter(reason => reason !== item.explanation)] } : guide;
      return item?.guidance ? withAdvice(withReason, item.guidance) : withReason;
    };
    // A retinol serum is used in the evening only (its own directions say so), so the treat step moves to the evening.
    const eveningTreat = (chosen.get('Serum')?.contains ?? []).includes('retinol');
    const placed = routine.steps.flatMap(step => {
      if (step.id === 'm-treat' && eveningTreat) {
        return [];
      }
      if (step.id === 'e-moisturise' && eveningTreat) {
        const treat = routine.steps.find(item => item.id === 'm-treat') as RoutineStep;
        return [{ ...treat, id: 'e-treat', period: 'evening' as const }, step];
      }
      return [step];
    });
    const steps: RoutineStep[] = placed.filter(step => !dropped(step)).map(step => {
      const name = step.detail ? nameFor(step.detail) : undefined;
      const guide = step.detail ? guideOf(step.detail as StepKey) : undefined;
      if (guide) {
        guides[step.id] = guide;
      }
      const photo = step.detail ? chosen.get(STEP_CATEGORY[step.detail])?.photo : undefined;
      return { ...step, ...(name ? { name } : {}), ...(photo ? { photo } : {}), ...(guide ? { meta: guide.rowMeta } : {}) };
    });
    // Screen 07: "missing items". A step left out to fit the budget stays visible as missing, with the best product for
    // it, instead of quietly disappearing.
    const missing: (MissingStep & { step: RoutineStep })[] = placed.filter(dropped).map(step => {
      const key = step.detail as StepKey;
      const category = STEP_CATEGORY[key];
      const suggestion = options.get(category)?.[0];
      return {
        key,
        category,
        suggestion,
        reason:
          profile.budgetCeiling === undefined
            ? 'Left out of your routine for now.'
            : suggestion?.price
              ? `Adding it would bring your routine to ${formatCeiling(fit.total + suggestion.amount, suggestion)} a month, above your ${formatCeiling(profile.budgetCeiling, suggestion)} budget. Add it when your budget allows.`
              : `Left out so your routine stays within your ${formatCeiling(profile.budgetCeiling, suggestion)} monthly budget. Add it when your budget allows.`,
        step: { ...step, id: `missing-${step.id}`, name: `${category}: not in your budget`, meta: 'Missing · tap to see an option' },
      };
    });
    const details = Object.fromEntries(
      Object.entries(productDetails).map(([key, detail]) => {
        const name = nameFor(key);
        return [key, name ? { ...detail, name } : detail];
      }),
    );
    const budget: RoutineBudget = {
      ceiling: profile.budgetCeiling,
      total: fit.total,
      over: fit.over,
      dropped: fit.dropped,
      owned,
      best: profile.budgetCeiling !== undefined && bestTotal > profile.budgetCeiling && bestPicks.some(item => !fit.picks.includes(item)) ? { picks: bestPicks.filter(item => !owned.includes(item.category)), total: bestTotal } : undefined,
    };
    return {
      steps,
      details,
      products: fit.picks,
      guides,
      missing,
      /** Every row of the routine in order: today's steps plus missing ones, which have ids starting "missing-". */
      rows: placed.map(step => (dropped(step) ? missing.find(item => item.step.id === `missing-${step.id}`)!.step : steps.find(item => item.id === step.id)!)),
      budget,
      heroSubtitle: profile.hasAnswers || latest ? routineSubtitle(profile, !!latest) : routine.heroSubtitle,
      /** Where the picks came from: the plan saved on the server, or the app's own ranking (a guest, or no plan yet). */
      source: serverPlan ? ('server' as const) : ('app' as const),
    };
  }, [products, profile, latest, readings, serverPlan, ownedKey]);
}

/** "$50" in the budget's own currency symbol when a product shows it, else a plain number. */
function formatCeiling(ceiling: number, sample?: Product): string {
  const symbol = sample?.price ? sample.price.replace(/[\d.,\s]/g, '') : '';
  const rounded = Math.round(ceiling * 100) / 100;
  return `${symbol}${Number.isInteger(rounded) ? rounded : rounded.toFixed(2)}`;
}

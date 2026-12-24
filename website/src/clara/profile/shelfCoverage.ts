import type { ShelfItem } from '../api/shelf';
import { shelfCategoryOf } from './shelfCategories';
import type { RoutineStep } from '../data/routine';
import { STEP_CATEGORY } from './stepCategory';

export type ShelfCoverage = {
  /** The shelf product that covers each routine row, by row id. */
  owned: Record<string, ShelfItem>;
  /** Product kinds the routine uses that the shelf has (in routine order). */
  covered: string[];
  /** Product kinds the routine uses that the shelf does not have yet. */
  missing: string[];
};

const WORDS: Record<string, string> = { Cleanser: 'Cleanser', Serum: 'Serum', Moisturizer: 'Moisturizer', Sunscreen: 'Sunscreen' };

/**
 * Which routine steps the person's own products already cover (onboarding spec, screen 07: "existing items that may fit
 * the routine, missing items"). A step is covered by the newest shelf product of the same kind.
 */
export function shelfCoverage(rows: RoutineStep[], shelf: ShelfItem[]): ShelfCoverage {
  const owned: Record<string, ShelfItem> = {};
  const covered: string[] = [];
  const missing: string[] = [];
  rows.forEach(row => {
    const category = row.detail ? STEP_CATEGORY[row.detail] : undefined;
    if (!category) {
      return;
    }
    const item = shelf.find(entry => entry.category_code === shelfCategoryOf(category));
    const word = WORDS[category] ?? category;
    if (item) {
      owned[row.id] = item;
      if (!covered.includes(word)) {
        covered.push(word);
      }
    } else if (!missing.includes(word)) {
      missing.push(word);
    }
  });
  return { owned, covered, missing };
}

/** "Cleanser, Serum and Sunscreen". */
export const listWords = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

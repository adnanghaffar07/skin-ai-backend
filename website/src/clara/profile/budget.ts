import type { Product, ProductCategory } from '../data/products';

/**
 * Fitting the routine to the monthly budget from the questionnaire. The same rule as the Clara API
 * (skin-ai-backend src/recommendations/budget.ts): the budget is for the whole routine per month, at Clara's prices.
 */

/** Optional steps, dropped in this order when even the cheapest choices do not fit. */
const DROP_ORDER: ProductCategory[] = ['Eye care', 'Exfoliant', 'Serum'];

export type BudgetFit = {
  /** One product per category kept, in the order of `categories`. */
  picks: Product[];
  /** What the picks cost together, leaving out the kinds the person already owns. */
  total: number;
  /** Even the cheapest essentials cost more than the budget. */
  over: boolean;
  dropped: ProductCategory[];
};

const cents = (amount: number) => Math.round(amount * 100);

/**
 * One product per category so the month's total fits `ceiling`, giving up as little fit as possible. `options` lists
 * each category's products best first. It keeps making the swap that saves the most per place given up in the ranking,
 * then drops optional steps if it still does not fit. Kinds in `owned` are on the person's shelf already: they cost
 * nothing this month, so they are never swapped or dropped (their pick stays as the suggestion for when it runs out).
 */
export function fitToBudget(options: Map<ProductCategory, Product[]>, categories: ProductCategory[], ceiling: number | undefined, owned: ProductCategory[] = []): BudgetFit {
  const present = categories.filter(category => (options.get(category) ?? []).length > 0);
  const index = new Map(present.map(category => [category, 0]));
  const kept = new Set(present);
  const paid = (category: ProductCategory) => kept.has(category) && !owned.includes(category);
  const pick = (category: ProductCategory) => (options.get(category) as Product[])[index.get(category) as number];
  const total = () => [...kept].filter(paid).reduce((sum, category) => sum + cents(pick(category).amount), 0);

  if (ceiling !== undefined) {
    const limit = cents(ceiling);
    while (total() > limit) {
      let best: { category: ProductCategory; to: number; value: number } | null = null;
      for (const category of [...kept].filter(paid)) {
        const list = options.get(category) as Product[];
        const from = index.get(category) as number;
        const current = cents(list[from].amount);
        const to = list.findIndex((item, i) => i > from && cents(item.amount) < current);
        if (to === -1) {
          continue;
        }
        const value = (current - cents(list[to].amount)) / (to - from);
        if (!best || value > best.value) {
          best = { category, to, value };
        }
      }
      if (best) {
        index.set(best.category, best.to);
        continue;
      }
      const drop = DROP_ORDER.find(paid);
      if (!drop) {
        break;
      }
      kept.delete(drop);
    }
  }

  const picks = present.filter(category => kept.has(category)).map(pick);
  const sum = picks.filter(item => !owned.includes(item.category)).reduce((acc, item) => acc + cents(item.amount), 0);
  return { picks, total: sum / 100, over: ceiling !== undefined && sum > cents(ceiling), dropped: present.filter(category => !kept.has(category)) };
}

/** Products grouped by category, keeping their order (best first). */
export function byCategory(products: Product[]): Map<ProductCategory, Product[]> {
  const map = new Map<ProductCategory, Product[]>();
  products.forEach(product => map.set(product.category, [...(map.get(product.category) ?? []), product]));
  return map;
}

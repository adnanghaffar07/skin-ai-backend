import type { Recommendation } from '../api/endpoints';
import type { Product } from '../data/products';

/**
 * The person's products in the order of the plan the server saved for them: in each category its best pick regardless of
 * price first, then its picks within the budget, then everything else in the app's own order. `ordered` is the app's
 * ranking, which has already left out anything the person avoids, so a server pick that the phone now leaves out (an
 * ingredient added to the avoid list since the plan was built) stays out. With no plan the app's order is kept.
 *
 * The routine then fits this order to the budget with the same rule as the server, so it lands on the server's picks.
 */
export function rankByPlan(ordered: Product[], plan: Recommendation | null): Product[] {
  if (!plan) {
    return ordered;
  }
  const allowed = new Map(ordered.map(product => [product.id, product]));
  const byRank = <T extends { rank: number }>(items: T[]) => [...items].sort((a, b) => a.rank - b.rank);
  const first: Product[] = [];
  const seen = new Set<string>();
  [...byRank(plan.best_products ?? []), ...byRank(plan.products)].forEach(item => {
    const product = allowed.get(item.product_id);
    if (product && !seen.has(product.id)) {
      seen.add(product.id);
      first.push(product);
    }
  });
  return [...first, ...ordered.filter(product => !seen.has(product.id))];
}

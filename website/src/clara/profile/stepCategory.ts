import type { ProductCategory } from '../data/products';

/** The product kind each routine step uses (the step's `detail` key). */
export const STEP_CATEGORY: Record<string, ProductCategory> = { cleanser: 'Cleanser', serum: 'Serum', barrier: 'Moisturizer', spf: 'Sunscreen' };

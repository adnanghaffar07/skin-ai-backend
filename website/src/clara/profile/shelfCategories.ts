/** The catalogue's product kinds, plus anything else someone owns. */
export const SHELF_CATEGORIES = [
  { code: 'cleansers', label: 'Cleanser' },
  { code: 'moisturizers', label: 'Moisturizer' },
  { code: 'serums', label: 'Serum' },
  { code: 'sunscreens', label: 'Sunscreen' },
  { code: 'exfoliants', label: 'Exfoliant' },
  { code: 'other', label: 'Other' },
] as const;
export type ShelfCategory = (typeof SHELF_CATEGORIES)[number]['code'];

/** The shelf category for the app's product category ("Cleanser" → "cleansers"). */
export const shelfCategoryOf = (category: string): ShelfCategory => {
  const found = SHELF_CATEGORIES.find(item => item.label === category);
  return found ? found.code : 'other';
};
export const shelfLabel = (code: ShelfCategory) => SHELF_CATEGORIES.find(item => item.code === code)?.label ?? 'Other';

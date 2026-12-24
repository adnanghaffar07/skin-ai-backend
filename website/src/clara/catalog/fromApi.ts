import { images } from '../assets/images';
import type { OrderItem, ProductDetail, ProductSummary } from '../api/endpoints';
import type { Product, ProductCategory, ProductSection } from '../data/products';
import { calmCaps } from '../utils/calmCaps';
import type { Concern, Ingredient, ProductInterest } from '../profile/skinProfile';

/**
 * The Clara API's product shapes turned into the app's own `Product`, so the screens stay as they were.
 * Pure functions: no React, no network.
 */

const CATEGORIES: Record<string, { category: ProductCategory; interest: ProductInterest }> = {
  cleansers: { category: 'Cleanser', interest: 'Cleansers' },
  serums: { category: 'Serum', interest: 'Serums' },
  moisturizers: { category: 'Moisturizer', interest: 'Moisturizers' },
  sunscreens: { category: 'Sunscreen', interest: 'Sunscreens' },
  exfoliants: { category: 'Exfoliant', interest: 'Exfoliants' },
  // Under-eye creams (AI layer: eye_care) come with serums: people who want serums get them when dark circles show.
  eye_care: { category: 'Eye care', interest: 'Serums' },
};

/** The server's questionnaire concern codes in the app's concern names. */
const CONCERNS: Record<string, Concern> = {
  acne_breakouts: 'acne',
  dark_spots: 'dark-spots',
  dryness_dehydration: 'dryness',
  fine_lines: 'fine-lines',
  redness_sensitivity: 'redness',
  uneven_texture: 'texture',
  // Read from the photo by the AI (extended scan): each counts toward the closest concern the app filters by.
  comedones: 'acne',
  enlarged_pores: 'oiliness',
  patchy_pigmentation: 'dark-spots',
};

/** Avoid-list codes the server reports for a product. */
const RESTRICTIONS: Record<string, Ingredient> = { fragrance: 'fragrance', retinol: 'retinol', essential_oils: 'essential-oils' };

/** Highlighted ingredients that count as strong actives (held back for sensitive skin and under-18s). */
const ACID = /\b(glycolic|lactic|salicylic|mandelic|azelaic)\b|\b(aha|bha|pha)\b/i;
const RETINOID = /\b(retinol|retinal|retinoid|tretinoin|retinyl)\b/i;

/**
 * A store's own product photo (a bottle on white) is shown whole on white; the bundled placeholder scenes keep filling
 * the frame as designed.
 */
export const productPhotoStyle = (photo: Product['photo']) =>
  typeof photo === 'object' && photo !== null && 'uri' in photo ? ({ resizeMode: 'contain', backgroundColor: '#FFFFFF' } as const) : null;

/** Shown until a product has its own photo, or when its photo cannot be loaded. */
export const PLACEHOLDER: Record<ProductCategory, number> = {
  Cleanser: images.shop.serumOrange,
  Serum: images.shop.serumRed,
  Moisturizer: images.shop.tube,
  Sunscreen: images.shop.tube,
  Exfoliant: images.shop.serumRed,
  'Eye care': images.shop.serumOrange,
};

const SYMBOLS: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', CAD: 'CA$', AUD: 'A$', INR: '₹', PKR: 'Rs ' };

/** "24" + "USD" -> "$24.00"; an unknown currency keeps its code ("AED 24.00"). */
export function formatMoney(amount: number | string, currency: string): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) {
    return '';
  }
  const symbol = SYMBOLS[currency] ?? `${currency} `;
  return `${symbol}${value.toFixed(2)}`;
}

/** 1069 -> "1,069" (Hermes has no reliable locale formatting). */
const withCommas = (count: number) => String(Math.round(count)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const unique = <T,>(items: T[]) => [...new Set(items)];

/** A listed product in the app's shape, or null for a category the app does not know (it is then left out). */
export function productFromApi(item: ProductSummary): Product | null {
  const kind = CATEGORIES[item.category_code];
  if (!kind) {
    return null;
  }
  const amount = item.price ? Number(item.price.amount) : NaN;
  const currency = item.price?.currency_code ?? '';
  // Lists and numbers from the server are read defensively: a missing list or a number sent as text ("4.5") must
  // never crash the app, because the catalogue is saved on the phone and would fail again at every launch.
  const highlighted = (item.highlighted_ingredients ?? []).join(' ');
  const contains = unique([
    ...(item.restriction_codes ?? []).map(code => RESTRICTIONS[code]).filter((code): code is Ingredient => !!code),
    ...(ACID.test(highlighted) ? (['acids'] as Ingredient[]) : []),
    ...(RETINOID.test(highlighted) ? (['retinol'] as Ingredient[]) : []),
  ]);
  const ratingAvg = Number(item.rating_avg);
  const ratingCount = Number(item.rating_count ?? 0);
  const rated = item.rating_avg !== null && Number.isFinite(ratingAvg) && ratingCount > 0;
  const was = Number(item.price?.compare_at_amount);
  return {
    id: item.id,
    name: calmCaps(item.name),
    brand: calmCaps(item.brand ?? ''),
    category: kind.category,
    origin: item.badge_code ?? '',
    price: Number.isFinite(amount) ? formatMoney(amount, currency) : '',
    was: item.price?.compare_at_amount && Number.isFinite(was) ? formatMoney(was, currency) : '',
    amount: Number.isFinite(amount) ? amount : 0,
    currency,
    rating: rated ? ratingAvg.toFixed(1) : '',
    reviews: rated ? `(${withCommas(ratingCount)})` : '',
    photo: item.image_url ? { uri: item.image_url } : PLACEHOLDER[kind.category],
    helpsWith: unique((item.concern_codes ?? []).map(code => CONCERNS[code]).filter((code): code is Concern => !!code)),
    contains,
    interest: kind.interest,
    // Out of stock at the store (CEO, Dec 2026): it can only be wishlisted, not added to the cart or bought. Unknown
    // stock (no store offer on record) counts as available.
    ...(item.in_stock === false ? { inStock: false } : item.in_stock === true ? { inStock: true } : {}),
    ...(item.sponsored ? { sponsored: true } : {}),
  };
}

/**
 * An item of a placed order, in the app's product shape so the cart and order cards can show it. It uses the name,
 * photo and price saved with the order, so it still shows when the product has left the shop or changed price.
 */
export function productFromOrderItem(item: OrderItem, currency: string): Product {
  const amount = Number(item.unit_amount);
  return {
    id: item.product_id,
    name: calmCaps(item.name),
    brand: calmCaps(item.brand ?? ''),
    category: 'Moisturizer',
    origin: '',
    price: formatMoney(amount, currency),
    was: '',
    amount,
    currency,
    rating: '',
    reviews: '',
    photo: item.image_url ? { uri: item.image_url } : PLACEHOLDER.Moisturizer,
  };
}

const readable = (items: ProductSummary[]) =>
  (items ?? [])
    .map(item => {
      try {
        return productFromApi(item);
      } catch {
        return null;
      }
    })
    .filter((item): item is Product => !!item);

/** Listed products in the app's shape. Unknown categories, and any product that cannot be read, are left out. */
export const productsFromApi = (items: ProductSummary[]) => readable(items).reduce(onePerProduct(), [] as Product[]);

/**
 * Every listed id, including a duplicate copy the shop shows only once (see onePerProduct), mapped to the product shown.
 * A cart, wishlist or saved order can hold the other copy's id; it must still find the product, not read as "no longer
 * available".
 */
export function productLookup(items: ProductSummary[], shown: Product[]): Map<string, Product> {
  const byKey = new Map(shown.map(product => [productKey(product), product]));
  const lookup = new Map(shown.map(product => [product.id, product]));
  for (const product of readable(items)) {
    const kept = byKey.get(productKey(product));
    if (kept && !lookup.has(product.id)) {
      lookup.set(product.id, kept);
    }
  }
  return lookup;
}

const productKey = (product: Product) => `${product.brand}|${product.name}`.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * The same product saved twice (the AI's product intake can add one again, sometimes sold out) is shown once, where it
 * first appears: the copy in stock wins. QA found "Multi-Calm Cream Cleanser" listed as "For you" and as "Out of stock".
 */
function onePerProduct() {
  const at = new Map<string, number>();
  return (kept: Product[], product: Product): Product[] => {
    const key = productKey(product);
    const index = at.get(key);
    if (index === undefined) {
      at.set(key, kept.length);
      kept.push(product);
    } else if (kept[index].inStock === false && product.inStock !== false) {
      kept[index] = product;
    }
    return kept;
  };
}

/**
 * A sentence that warns rather than praises ("It contains fragrance", "Not for sensitive skin"): it belongs under
 * Cautions, never in Key Benefits with a tick (QA: "It contains fragrance" was ticked as a benefit).
 */
const WARNING = /\b(contains?|includes?|has)\b[^.]*\b(fragrance|parfum|perfume|retinol|alcohol|essential oils?|acids?)\b|\b(not (suitable|recommended)|avoid|may (cause|irritate|sting)|patch test)\b/i;

/** Up to three short benefit lines from the product's benefits text, without warnings. */
export function benefitLines(text: string | null): string[] {
  return (text ?? '')
    .replace(/([.!?])\s+/g, '$1\n')
    .split(/\n+/)
    .map(line => line.trim().replace(/[.!]$/, ''))
    .filter(line => line && !WARNING.test(line))
    .slice(0, 3);
}

const FLAG_NAMES: Record<string, string> = {
  fragrance: 'fragrance',
  retinol: 'retinol',
  exfoliating_acid: 'exfoliating acids',
  essential_oil: 'essential oils',
};

/**
 * What the AI found about fragrance, retinol, exfoliating acids and essential oils. With the full ingredient list a missing
 * flag means the ingredient is not there; from the name and description alone it proves nothing, and the text says so.
 * Empty when the product was not checked.
 */
export function ingredientCheck(flags: string[] | undefined, basis: ProductDetail['ingredient_flags_basis']): string {
  if (basis !== 'ingredient_list' && basis !== 'name_and_description') {
    return '';
  }
  const found = (flags ?? []).map(flag => FLAG_NAMES[flag]).filter((name): name is string => !!name);
  const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]);
  const contains = found.length ? `Contains ${list(found)}.` : '';
  if (basis === 'ingredient_list') {
    const free = Object.values(FLAG_NAMES).filter(name => !found.includes(name));
    return [contains, free.length ? `Free of ${list(free)} (checked against the full ingredient list).` : ''].filter(Boolean).join(' ');
  }
  return [
    contains || 'No fragrance, retinol, exfoliating acids or essential oils are mentioned.',
    'The full ingredient list was not available, so please check the label.',
  ].join(' ');
}

/** The Product details accordion, from the full product. Sections the catalogue has nothing for are left out. */
export function detailSections(detail: ProductDetail): ProductSection[] {
  const ingredients = (detail.ingredients ?? []).map(item => item.display_name || item.inci_name).join(', ');
  const sections: ProductSection[] = [
    { id: 'check', title: 'Ingredient check', body: ingredientCheck(detail.ingredient_flags, detail.ingredient_flags_basis) },
    { id: 'ingredients', title: 'Ingredients', body: ingredients },
    { id: 'how', title: 'How to use', body: detail.how_to_use ?? '' },
    { id: 'suitable', title: 'Suitable for', body: detail.suitable_for ?? '' },
    { id: 'cautions', title: 'Cautions & warnings', body: detail.cautions ?? '' },
  ];
  return sections.filter(section => section.body.trim().length > 0);
}

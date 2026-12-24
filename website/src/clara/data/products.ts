import type { ImageSourcePropType } from 'react-native';
import type { Concern, Ingredient, ProductInterest } from '../profile/skinProfile';

/** The product kinds the catalogue stocks (the API's category codes, in the app's words). Eye care comes from the AI. */
export type ProductCategory = 'Cleanser' | 'Serum' | 'Moisturizer' | 'Sunscreen' | 'Exfoliant' | 'Eye care';

/**
 * A product as the screens show it. Products come from the Clara API (see catalog/fromApi.ts); nothing here is sample data.
 */
export type Product = {
  id: string;
  name: string;
  brand: string;
  category: ProductCategory;
  /** Short market badge shown in the photo corner ("US"); empty when the catalogue gives none. */
  origin: string;
  /** Formatted price ("$24.00"); empty when the product has no price in this market. */
  price: string;
  /** Formatted price before discount; empty when there is none. */
  was: string;
  /** Price as a number, for cart totals. */
  amount: number;
  currency: string;
  /** Average rating ("4.5"); empty when nobody has rated it. */
  rating: string;
  /** Rating count in brackets ("(1,069)"); empty when nobody has rated it. */
  reviews: string;
  photo: ImageSourcePropType;
  /** Skin concerns this product is meant for; used to put the best matches first. */
  helpsWith?: Concern[];
  /** Notable ingredients, so people who react to them (or have sensitive skin) are not shown the wrong thing. */
  contains?: Ingredient[];
  /** Which kind of product it is for the "product types you are interested in" answer. */
  interest?: ProductInterest;
  /** False when the stores Clara buys from are out of it; undefined when unknown. */
  inStock?: boolean;
  /** A paid placement: shown with a "Sponsored" label, never as a match for the person. */
  sponsored?: boolean;
};

export type ProductSection = { id: string; title: string; body: string };

export const productFilters = ['All', 'Cleanser', 'Serum', 'Moisturizer', 'Sunscreen', 'Exfoliant'] as const;

export type Review = { id: string; name: string; initials: string; rating: number; date: string; text: string; helpful: number; /** Sample reviews show the product photo; reviews written in the app have none yet. */ withPhoto?: boolean };

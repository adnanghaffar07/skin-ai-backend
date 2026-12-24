import { api } from './http';
import type { ShelfCategory } from '../profile/shelfCategories';

export { SHELF_CATEGORIES, shelfCategoryOf, shelfLabel } from '../profile/shelfCategories';
export type { ShelfCategory } from '../profile/shelfCategories';

export type ShelfItem = {
  id: string;
  product_id: string | null;
  name: string;
  brand: string | null;
  category_code: ShelfCategory;
  note: string | null;
  image_url: string | null;
  created_at: string;
};

export type NewShelfItem = { product_id: string } | { name: string; brand?: string; category_code: ShelfCategory; note?: string; image_url?: string };

export const listShelf = () => api<{ items: ShelfItem[] }>('/me/shelf');
export const addShelfItem = (item: NewShelfItem) => api<ShelfItem>('/me/shelf', { method: 'POST', body: item });
export const removeShelfItem = (id: string) => api<void>(`/me/shelf/${encodeURIComponent(id)}`, { method: 'DELETE' });

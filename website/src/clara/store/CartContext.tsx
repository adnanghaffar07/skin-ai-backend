import { track } from '../analytics/track';
import React, { createContext, ReactNode, useCallback, useContext, useMemo } from 'react';
import type { Product } from '../data/products';
import { useCatalog } from './CatalogContext';

const photoUri = (product: Product | undefined) => {
  const photo = product?.photo as { uri?: string } | undefined;
  return typeof photo?.uri === 'string' ? photo.uri : undefined;
};
const canBuy = (product: Product | undefined) => !!product && product.amount > 0 && product.inStock !== false;
import { askForPushOnce } from '../push/push';
import { STORAGE_KEYS, useStoredState } from './storage';

export type CartLine = { product: Product; qty: number };
/** A cart product that cannot be bought now: out of stock, gone from the shop, or with no price. Kept by name to show it. */
export type UnavailableLine = { id: string; qty: number; name: string; photo?: string; /** Out of stock at the store, or gone from the shop. */ reason: 'out_of_stock' | 'gone' };
/** A saved cart line; the product's name and photo are kept from when it was added, for when it later leaves the shop. */
type Item = { id: string; qty: number; name?: string; photo?: string };

/**
 * The most of one product a cart line can hold: an order takes at most 10 of each product (the server refuses more).
 * Before this cap the cart let QA set 73, saved 20 on the account and showed 20 after signing in again (QA #16).
 */
export const MAX_QTY = 10;
const clampQty = (qty: number) => Math.min(MAX_QTY, Math.max(1, Math.round(qty) || 1));

export const toMoney = (value: number) => `$${value.toFixed(2)}`;

type CartValue = {
  lines: CartLine[];
  /**
   * Products in the cart that can no longer be bought, flagged in the cart before checkout (QA #19). Empty until the
   * catalogue has loaded, so nothing is flagged while it is still arriving.
   */
  unavailable: UnavailableLine[];
  count: number;
  /** What the products cost at Clara's prices. Delivery is added at checkout, from the shipping option chosen there. */
  subtotal: number;
  add: (productId: string, qty?: number) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  /** The raw lines (product id and quantity), including products the catalogue has not loaded yet. */
  items: { id: string; qty: number }[];
  /** Adds lines from another phone (the account): a product in both keeps the larger quantity. */
  merge: (more: { id: string; qty: number }[]) => void;
  /** The saved cart has been read from storage. */
  ready: boolean;
};

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  // The cart starts empty: the bar's count and the cart only ever show what was added with "Add to Cart".
  const [items, setItems, ready] = useStoredState<Item[]>(STORAGE_KEYS.cart, []);
  // Lines whose product cannot be bought are left out of the totals and, once the catalogue is in, flagged.
  const { find, status } = useCatalog();

  const add = useCallback(
    (productId: string, qty = 1) => {
      const product = find(productId);
      // An out-of-stock product never goes in the cart, whichever button asked (it can only be wishlisted).
      if (product?.inStock === false) {
        return;
      }
      track('cart_added', { product_id: productId, quantity: clampQty(qty) });
      const snapshot = product ? { name: product.name, photo: photoUri(product) } : {};
      // First add: the moment cart reminders make sense, so notification permission is asked here.
      askForPushOnce();
      setItems(prev =>
        prev.some(i => i.id === productId)
          ? prev.map(i => (i.id === productId ? { ...i, ...snapshot, qty: clampQty(i.qty + qty) } : i))
          : [...prev, { id: productId, qty: clampQty(qty), ...snapshot }],
      );
    },
    [setItems, find],
  );
  // A line may hold a duplicate copy's id (see productLookup): it is the same product as the one shown.
  const same = useCallback((itemId: string, productId: string) => itemId === productId || find(itemId)?.id === productId, [find]);
  const setQty = useCallback((productId: string, qty: number) => {
    setItems(prev => prev.map(i => (same(i.id, productId) ? { ...i, qty: clampQty(qty) } : i)));
  }, [setItems, same]);
  const clear = useCallback(() => setItems([]), [setItems]);
  const remove = useCallback((productId: string) => setItems(prev => prev.filter(i => !same(i.id, productId))), [setItems, same]);
  const merge = useCallback((more: { id: string; qty: number }[]) => {
    setItems(prev => {
      const next = prev.map(item => {
        const other = more.find(line => line.id === item.id);
        return other ? { ...item, qty: clampQty(Math.max(item.qty, other.qty)) } : item;
      });
      return [...next, ...more.filter(line => !prev.some(item => item.id === line.id)).map(line => ({ ...line, qty: clampQty(line.qty) }))];
    });
  }, [setItems]);

  const value = useMemo<CartValue>(() => {
    // One line per product, even when the cart holds both copies of a duplicate.
    const byProduct = new Map<string, CartLine>();
    for (const item of items) {
      const product = find(item.id);
      if (product && canBuy(product)) {
        const line = byProduct.get(product.id);
        byProduct.set(product.id, { product, qty: clampQty((line?.qty ?? 0) + item.qty) });
      }
    }
    const lines = [...byProduct.values()];
    const unavailable: UnavailableLine[] =
      status === 'ready'
        ? items.flatMap(item => {
            const product = find(item.id);
            return canBuy(product)
              ? []
              : [{ id: item.id, qty: clampQty(item.qty), name: product?.name ?? item.name ?? '', photo: photoUri(product) ?? item.photo, reason: product && product.amount > 0 ? ('out_of_stock' as const) : ('gone' as const) }];
          })
        : [];
    const subtotal = lines.reduce((sum, line) => sum + line.product.amount * line.qty, 0);
    return { lines, unavailable, count: lines.reduce((n, l) => n + l.qty, 0), subtotal, add, setQty, remove, clear, items, merge, ready };
  }, [items, find, status, add, setQty, remove, clear, merge, ready]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside CartProvider');
  }
  return ctx;
}

import { track } from '../analytics/track';
import React, { createContext, ReactNode, useCallback, useContext, useMemo } from 'react';
import { askForPushOnce } from '../push/push';
import { STORAGE_KEYS, useStoredState } from './storage';

type WishlistValue = {
  /** Product ids, newest first. */
  ids: string[];
  has: (productId: string) => boolean;
  toggle: (productId: string) => void;
  /** Empties the list (signing out: the next person on this phone starts with none). */
  clear: () => void;
  /** Adds products hearted on another phone (from the account), after this phone's own. */
  merge: (more: string[]) => void;
  /** The saved wishlist has been read from storage. */
  ready: boolean;
};

const WishlistContext = createContext<WishlistValue | null>(null);

/** The products the user hearted anywhere in the app (shop, Home, product page, cart); kept on the device. */
export function WishlistProvider({ children }: { children: ReactNode }) {
  const [ids, setIds, ready] = useStoredState<string[]>(STORAGE_KEYS.wishlist, []);

  const toggle = useCallback(
    (productId: string) => {
      track(ids.includes(productId) ? 'wishlist_removed' : 'wishlist_added', { product_id: productId });
      setIds(prev => {
        if (prev.includes(productId)) {
          return prev.filter(id => id !== productId);
        }
        // Saving a product: back-in-stock alerts make sense now, so notification permission is asked here.
        askForPushOnce();
        return [productId, ...prev];
      });
    },
    [ids, setIds],
  );

  const clear = useCallback(() => setIds([]), [setIds]);
  const merge = useCallback((more: string[]) => setIds(prev => [...prev, ...more.filter(id => !prev.includes(id))]), [setIds]);

  const value = useMemo(() => ({ ids, has: (productId: string) => ids.includes(productId), toggle, clear, merge, ready }), [ids, toggle, clear, merge, ready]);
  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error('useWishlist must be used inside WishlistProvider');
  }
  return ctx;
}

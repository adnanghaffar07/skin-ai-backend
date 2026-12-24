import { useCallback, useEffect, useState } from 'react';
import { addShelfItem, listShelf, NewShelfItem, removeShelfItem, ShelfItem } from '../api/shelf';
import { apiLog } from '../api/log';
import { calmCaps } from '../utils/calmCaps';
import { getSession } from '../api/session';

// One copy for every screen (Shelf, a product page, the routine), so adding on one shows on the others at once.
let items: ShelfItem[] | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<(next: ShelfItem[] | null) => void>();

function publish(next: ShelfItem[] | null) {
  items = next && next.map(item => ({ ...item, name: calmCaps(item.name), brand: item.brand && calmCaps(item.brand) }));
  listeners.forEach(listener => listener(items));
}

function load(fresh = false): Promise<void> {
  if (!getSession()) {
    publish(null);
    return Promise.resolve();
  }
  if (fresh || !loading) {
    loading = listShelf()
      .then(result => publish(Array.isArray(result?.items) ? result.items : []))
      .catch(error => {
        loading = null;
        throw error;
      });
  }
  return loading;
}

/** Forgets the shelf (sign out), so the next person does not see it. */
export function clearShelfCache() {
  loading = null;
  publish(null);
}

/** "My Skincare Shelf": products the signed-in person already owns. Guests have no shelf (null). */
export function useShelf() {
  const [shelf, setShelf] = useState<ShelfItem[] | null>(items);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    listeners.add(setShelf);
    load().catch(error => {
      apiLog('shelf could not be loaded', String(error));
      setFailed(true);
    });
    return () => {
      listeners.delete(setShelf);
    };
  }, []);

  const refresh = useCallback(() => {
    setFailed(false);
    return load(true).catch(error => {
      apiLog('shelf could not be loaded', String(error));
      setFailed(true);
    });
  }, []);

  const add = useCallback(async (item: NewShelfItem) => {
    const added = await addShelfItem(item);
    publish([added, ...(items ?? []).filter(existing => existing.id !== added.id)]);
    return added;
  }, []);

  const remove = useCallback(async (id: string) => {
    const before = items;
    publish((items ?? []).filter(item => item.id !== id));
    try {
      await removeShelfItem(id);
    } catch (error) {
      publish(before);
      throw error;
    }
  }, []);

  const has = useCallback((productId: string) => !!shelf?.some(item => item.product_id === productId), [shelf]);

  return { shelf: shelf ?? [], loaded: shelf !== null, failed, refresh, add, remove, has };
}

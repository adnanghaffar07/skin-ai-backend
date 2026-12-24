import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_MARKET } from '../api/config';
import { listProducts, ProductSummary } from '../api/endpoints';
import { apiLog } from '../api/log';
import { productLookup, productsFromApi } from '../catalog/fromApi';
import type { Product } from '../data/products';
import { STORAGE_KEYS, useStoredState } from './storage';

/** A page of 50 is the API's maximum; 10 pages is far more than the catalogue holds, and stops a runaway loop. */
const PAGE_SIZE = 50;
const MAX_PAGES = 10;

type Saved = { market: string; fetchedAt: string; items: ProductSummary[] };

export type CatalogStatus = 'loading' | 'ready' | 'error';

type CatalogValue = {
  /** Every product on sale in the market, in the API's order (name). Empty until loaded. */
  products: Product[];
  /** 'error' only when nothing could be loaded and nothing was saved from an earlier visit. */
  status: CatalogStatus;
  market: string;
  find: (id: string) => Product | undefined;
  reload: () => void;
};

const CatalogContext = createContext<CatalogValue | null>(null);

async function fetchAll(market: string): Promise<ProductSummary[]> {
  const items: ProductSummary[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await listProducts({ market, limit: PAGE_SIZE, cursor });
    items.push(...result.items);
    if (!result.next_cursor) {
      break;
    }
    cursor = result.next_cursor;
  }
  return items;
}

/**
 * The product catalogue from the Clara API. It works for guests too (products are public). The last good copy is kept on
 * the phone, so the shop opens straight away and still works offline; a fresh copy is fetched on every start.
 */
export function CatalogProvider({ children }: { children: ReactNode }) {
  const market = DEFAULT_MARKET;
  const [saved, setSaved, savedReady] = useStoredState<Saved | null>(STORAGE_KEYS.catalog, null);
  const [status, setStatus] = useState<CatalogStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    if (!savedReady) {
      return;
    }
    const run = ++latest.current;
    setStatus('loading');
    fetchAll(market)
      .then(items => {
        if (run === latest.current) {
          setSaved({ market, fetchedAt: new Date().toISOString(), items });
          setStatus('ready');
        }
      })
      .catch(error => {
        apiLog('catalogue could not be loaded', String(error));
        if (run === latest.current) {
          setStatus('error');
        }
      });
    // `saved` is only written here, so it is not a dependency: reading it would refetch after every save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedReady, market, attempt]);

  const products = useMemo(() => (saved && saved.market === market ? productsFromApi(saved.items) : []), [saved, market]);
  // Duplicate copies' ids find the product shown too (a cart line may hold either copy's id).
  const byId = useMemo(() => (saved && saved.market === market ? productLookup(saved.items, products) : new Map<string, Product>()), [saved, market, products]);
  const find = useCallback((id: string) => byId.get(id), [byId]);
  const reload = useCallback(() => setAttempt(value => value + 1), []);

  // A failed refresh is not an error while an earlier copy is still on the phone.
  const shownStatus: CatalogStatus = status === 'error' && products.length > 0 ? 'ready' : status;

  const value = useMemo<CatalogValue>(() => ({ products, status: shownStatus, market, find, reload }), [products, shownStatus, market, find, reload]);
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const ctx = useContext(CatalogContext);
  if (!ctx) {
    throw new Error('useCatalog must be used inside CatalogProvider');
  }
  return ctx;
}

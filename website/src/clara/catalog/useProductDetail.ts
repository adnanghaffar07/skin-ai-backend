import { useCallback, useEffect, useState } from 'react';
import { getProduct, ProductDetail } from '../api/endpoints';
import { apiLog } from '../api/log';
import { calmCaps } from '../utils/calmCaps';
import { useCatalog } from '../store/CatalogContext';

/** Full details are fetched once per product per app run; the list already carries name, price and rating. */
const cache = new Map<string, ProductDetail>();

const calm = (text: string | null) => text && calmCaps(text, true);
/** The store's own words, without its all-caps sentences. Ingredient names stay exactly as listed. */
const readable = (detail: ProductDetail): ProductDetail => ({
  ...detail,
  name: calmCaps(detail.name),
  brand: calmCaps(detail.brand ?? ''),
  description: calm(detail.description),
  benefits: calm(detail.benefits),
  how_to_use: calm(detail.how_to_use),
  suitable_for: calm(detail.suitable_for),
  cautions: calm(detail.cautions),
});

export type DetailState = { detail?: ProductDetail; loading: boolean; failed: boolean; retry: () => void };

/** The full product (ingredients, how to use, cautions) for Product details. */
export function useProductDetail(id: string): DetailState {
  const { market } = useCatalog();
  const [detail, setDetail] = useState<ProductDetail | undefined>(() => cache.get(id));
  const [loading, setLoading] = useState(!cache.has(id));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return undefined;
    const known = cache.get(id);
    if (known) {
      setDetail(known);
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    getProduct(id, market)
      .then(reply => {
        const result = readable(reply);
        cache.set(id, result);
        if (!cancelled) {
          setDetail(result);
        }
      })
      .catch(error => {
        apiLog(`product ${id} could not be loaded`, String(error));
        if (!cancelled) {
          setFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, market, attempt]);

  const retry = useCallback(() => setAttempt(value => value + 1), []);
  return { detail, loading, failed, retry };
}

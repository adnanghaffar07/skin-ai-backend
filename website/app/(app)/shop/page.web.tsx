'use client';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { track } from '@/clara/analytics/track';
import { productFilters, type Product } from '@/clara/data/products';
import { usePlanIsForNewest, useScanAi } from '@/clara/hooks/useFindings';
import { useScan } from '@/clara/hooks/useScan';
import { recommend, withAiFindings } from '@/clara/profile/recommend';
import { rankByPlan } from '@/clara/profile/serverPlan';
import { useSkinProfile } from '@/clara/profile/useSkinProfile';
import { useCart } from '@/clara/store/CartContext';
import { useCatalog } from '@/clara/store/CatalogContext';
import { usePlan } from '@/clara/store/PlanContext';
import { useWishlist } from '@/clara/store/WishlistContext';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { ProductCard } from '@/web/ui/cards';
import { EmptyState, Icon, ICONS, Spinner } from '@/web/ui/kit';

const TOP_PICKS = 6;
const CARD_BATCH = 24;
const typeWords = (category: string) => `${category.toLowerCase()}s`;

/** The app's Shop tab (ScanResultScreen): products picked for the person, with search and type filters. */
export default function ShopPage() {
  return (
    <AppShell>
      <Shop />
    </AppShell>
  );
}

function Shop() {
  const { scan } = useScan();
  const aiResults = useScanAi(scan?.id);
  const levels = useMemo(() => withAiFindings(scan?.levels ?? [], aiResults), [scan?.levels, aiResults]);
  const { add } = useCart();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<string>('All');
  const [shownCount, setShownCount] = useState(CARD_BATCH);
  const wishlist = useWishlist();
  const profile = useSkinProfile();
  const { products, status, reload } = useCatalog();
  const { plan } = usePlan();
  const planForNewest = usePlanIsForNewest();
  const picks = useMemo(() => {
    const ranked = recommend(products, profile, levels ?? [], false);
    const forPlan = planForNewest ? plan : null;
    const forYou = new Set([...ranked.forYou, ...(forPlan?.products ?? []).map(item => item.product_id)]);
    return { ...ranked, ordered: rankByPlan(ranked.ordered, forPlan), forYou };
  }, [products, profile, levels, plan, planForNewest]);
  const search = useDeferredValue(query);
  const unpickedType = filter !== 'All' && !!profile.interests && !picks.ordered.some(p => p.category === filter) && !picks.aboveBudget.some(p => p.category === filter);
  const widen = !!profile.interests && (unpickedType || !!search.trim());
  const wide = useMemo(() => (widen ? recommend(products, { ...profile, interests: undefined }, levels ?? [], false) : null), [widen, products, profile, levels]);
  const shown = widen && wide ? wide : picks;
  const visible = useMemo(() => {
    const words = search.trim().toLowerCase();
    return shown.ordered.filter(p => (filter === 'All' || p.category === filter) && (!words || `${p.brand} ${p.name}`.toLowerCase().includes(words)));
  }, [shown, filter, search]);
  // Counted once the person stops typing, and never with the words.
  const counted = useRef('');
  const found = visible.length;
  useEffect(() => {
    const words = search.trim().toLowerCase();
    if (words.length < 2) {
      counted.current = '';
      return undefined;
    }
    const pause = setTimeout(() => {
      if (words !== counted.current) {
        counted.current = words;
        track('search_used', { results: found });
      }
    }, 1500);
    return () => clearTimeout(pause);
  }, [search, found]);
  const sectioned = filter === 'All' && !search.trim();
  const hasBudget = profile.budgetCeiling !== undefined;
  const inStock = visible.filter(p => p.inStock !== false);
  const topPicks = inStock.slice(0, TOP_PICKS);
  const topIds = new Set(topPicks.map(p => p.id));
  const budgetTop = sectioned && hasBudget ? topPicks : [];
  const rest = sectioned ? visible.filter(p => !topIds.has(p.id)) : inStock;
  const soldOut = sectioned ? [] : visible.filter(p => p.inStock === false);
  const drawn = rest.slice(0, shownCount);
  const aboveBudget = useMemo(
    () => shown.aboveBudget.filter(p => (filter === 'All' || p.category === filter) && `${p.brand} ${p.name}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 6),
    [shown, filter, search],
  );
  const bestPicks = sectioned && !hasBudget ? topPicks : aboveBudget.filter(p => p.inStock !== false);

  const grid = (list: Product[]) => (
    <div className="c-grid">
      {list.map(product => (
        <ProductCard
          key={product.id}
          product={product}
          liked={wishlist.has(product.id)}
          onToggleLike={() => wishlist.toggle(product.id)}
          onAdd={() => add(product.id)}
          href={routes.product(product.id)}
          bestMatch={shown.forYou.has(product.id)}
        />
      ))}
    </div>
  );
  const block = (title: string, note: string | null, list: Product[]) => (
    <section className="c-shop-block">
      <h2 className="c-h3">{title}</h2>
      {note ? <p className="c-body">{note}</p> : null}
      {grid(list)}
    </section>
  );

  return (
    <div className="c-page">
      <header className="c-home__head">
        <div>
          <p className="c-eyebrow">Shop</p>
          <h1 className="c-h1">
            Products picked <span className="c-accent">for your skin.</span>
          </h1>
        </div>
      </header>
      <div className="c-shop-bar">
        <p className="c-note-title">Recommended Products</p>
        <label className="c-search">
          <Icon paths={ICONS.search} size={18} />
          <span className="c-sr">Search products</span>
          <input
            type="search"
            placeholder="Search products"
            value={query}
            onChange={event => {
              setQuery(event.target.value);
              setShownCount(CARD_BATCH);
            }}
          />
        </label>
        <div className="c-chips" role="group" aria-label="Product type">
          {productFilters.map(option => (
            <button
              key={option}
              type="button"
              className="c-chip"
              aria-pressed={filter === option}
              onClick={() => {
                setFilter(option);
                setShownCount(CARD_BATCH);
              }}>
              {option}
            </button>
          ))}
        </div>
      </div>

      {unpickedType && visible.length > 0 ? (
        <div className="c-card c-card--soft" style={{ marginBottom: 16 }}>
          <p className="c-card__title">{`Best ${typeWords(filter)} for you`}</p>
          <p className="c-body">{`These suit your skin best. You didn’t choose ${typeWords(filter)} in your answers, so they are not in your routine picks.`}</p>
        </div>
      ) : null}
      {products.length === 0 && status === 'loading' ? <Spinner label="Loading products" /> : null}
      {products.length === 0 && status === 'error' ? (
        <p className="c-body">
          We couldn’t load products. Check your connection.{' '}
          <button type="button" className="c-link" onClick={reload}>
            Try again
          </button>
        </p>
      ) : null}
      {products.length === 0 && status === 'ready' ? <p className="c-body">No products are available here yet.</p> : null}
      {products.length > 0 && visible.length === 0 ? (
        aboveBudget.length > 0 ? (
          <p className="c-body">{`Nothing here fits a $${profile.budgetCeiling ?? 0} monthly budget on its own. See the best picks below.`}</p>
        ) : query.trim() ? (
          <EmptyState compact icon={ICONS.search} title={`No products match “${query.trim()}”`} body="Try another word, or clear the search to see everything." action="Clear search" onAction={() => setQuery('')} />
        ) : (
          <p className="c-body">No products in this category yet.</p>
        )
      ) : null}
      {budgetTop.length > 0 ? block(`Within your $${profile.budgetCeiling} budget`, 'The best matches for your scan and answers that fit your monthly budget.', budgetTop) : null}
      {bestPicks.length > 0 && sectioned
        ? block(
            'Best picks for you',
            hasBudget
              ? `The closest matches for your skin, and any step your routine needs, even above your $${profile.budgetCeiling} budget.`
              : 'The closest matches for what your scan found and what you told us.',
            bestPicks,
          )
        : null}
      {drawn.length > 0 ? block(sectioned ? (hasBudget ? 'More within your budget' : 'More products') : 'Results', null, drawn) : null}
      {drawn.length < rest.length ? (
        <div className="c-loadmore">
          <button type="button" className="c-btn c-btn--outline" onClick={() => setShownCount(count => count + CARD_BATCH)}>
            Show more products
          </button>
        </div>
      ) : null}
      {!sectioned && aboveBudget.length > 0 ? block(`Above your $${profile.budgetCeiling ?? 0} budget`, 'A closer match for your skin, or a step your routine needs.', aboveBudget) : null}
      {soldOut.length > 0 ? block('Out of stock right now', null, soldOut) : null}
    </div>
  );
}

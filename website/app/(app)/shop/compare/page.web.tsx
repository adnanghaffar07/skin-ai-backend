'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type CSSProperties, useMemo, useState } from 'react';
import type { Product } from '@/clara/data/products';
import { useFindings } from '@/clara/hooks/useFindings';
import { scanConcerns } from '@/clara/profile/recommend';
import type { Concern, Ingredient } from '@/clara/profile/skinProfile';
import { useSkinProfile } from '@/clara/profile/useSkinProfile';
import { useCatalog } from '@/clara/store/CatalogContext';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { ProductPhoto } from '@/web/ui/cards';
import { PageHead } from '@/web/ui/kit';

/** The app's CompareScreen: up to three products of the same kind, side by side. */
export default function ComparePage() {
  return (
    <AppShell>
      <CompareKeyed />
    </AppShell>
  );
}

// A new ?ids= list starts a fresh comparison.
function CompareKeyed() {
  const ids = useSearchParams().get('ids') ?? '';
  return <Compare key={ids} initial={ids.split(',').filter(Boolean)} />;
}

const MAX = 3;
const CONCERN_WORDS: Record<Concern, string> = {
  acne: 'Breakouts',
  'dark-spots': 'Dark spots',
  dryness: 'Dryness',
  'fine-lines': 'Fine lines',
  redness: 'Redness',
  texture: 'Texture',
  oiliness: 'Oiliness',
};
const INGREDIENT_WORDS: Record<Ingredient, string> = { fragrance: 'Fragrance', retinol: 'Retinol', acids: 'Exfoliating acids', 'essential-oils': 'Essential oils' };

type Row = { label: string; value: (product: Product) => string; good?: (product: Product) => boolean; warn?: (product: Product) => boolean };

function Compare({ initial }: { initial: string[] }) {
  const { products, find } = useCatalog();
  const profile = useSkinProfile();
  const { readings } = useFindings();
  // What the person said bothers them, plus what their latest scan showed (the same findings as the scan tiles).
  const mine = useMemo(() => [...new Set([...profile.concerns, ...scanConcerns(readings)])], [profile.concerns, readings]);
  const [ids, setIds] = useState<string[]>(initial.slice(0, MAX));
  const chosen = ids.flatMap(id => find(id) ?? []);
  const category = chosen[0]?.category;
  // Others of the same kind to add, the person's best matches first.
  const others = useMemo(
    () =>
      products
        .filter(product => product.category === category && !ids.includes(product.id))
        .sort((a, b) => (b.helpsWith ?? []).filter(c => mine.includes(c)).length - (a.helpsWith ?? []).filter(c => mine.includes(c)).length),
    [products, category, ids, mine],
  );

  const forYou = (product: Product) => (product.helpsWith ?? []).filter(concern => mine.includes(concern));
  const avoided = (product: Product) => (product.contains ?? []).filter(item => profile.avoid.includes(item) || (item === 'fragrance' && profile.sensitivity === 'very'));

  const rows: Row[] = [
    { label: 'Price', value: product => product.price || 'Not sold here' },
    { label: 'Rating', value: product => (product.rating ? `${product.rating} ★ ${product.reviews}` : 'No ratings yet') },
    { label: 'Made for', value: product => (product.helpsWith?.length ? product.helpsWith.map(c => CONCERN_WORDS[c]).join(', ') : 'General care') },
    { label: 'Matches your concerns', value: product => (forYou(product).length ? forYou(product).map(c => CONCERN_WORDS[c]).join(', ') : 'None of yours'), good: product => forYou(product).length > 0 },
    { label: 'Contains', value: product => (product.contains?.length ? product.contains.map(i => INGREDIENT_WORDS[i]).join(', ') : 'None of the common irritants'), warn: product => avoided(product).length > 0 },
    { label: 'For your skin', value: product => (avoided(product).length ? `Has ${avoided(product).map(i => INGREDIENT_WORDS[i].toLowerCase()).join(', ')}, which you avoid` : 'Nothing you avoid'), good: product => avoided(product).length === 0, warn: product => avoided(product).length > 0 },
  ];

  const tone = (row: Row, product: Product) => (row.warn?.(product) ? ' c-sm-warn' : row.good?.(product) ? ' c-sm-good' : '');

  return (
    <div className="c-page c-narrow">
      <PageHead eyebrow="Shop" title="Compare" back fallback={routes.shop} />
      <div className="c-sm-cmp" style={{ '--n': Math.max(chosen.length, 1) } as CSSProperties}>
        <div className="c-sm-cmp__row c-sm-cmp__row--head">
          <span className="c-sm-cmp__label" aria-hidden="true" />
          {chosen.map(product => (
            <div key={product.id} className="c-sm-cmp__col">
              <Link href={routes.product(product.id)} className="c-sm-cmp__head">
                <ProductPhoto product={product} className="c-sm-cmp__photo" />
                <span className="c-sm-cmp__brand">{product.brand}</span>
                <span className="c-sm-cmp__name">{product.name}</span>
              </Link>
              {chosen.length > 1 ? (
                <button type="button" className="c-link c-sm-cmp__remove" onClick={() => setIds(list => list.filter(id => id !== product.id))}>
                  Remove
                </button>
              ) : null}
            </div>
          ))}
        </div>
        {rows.map(row => (
          <div key={row.label} className="c-sm-cmp__row">
            <span className="c-sm-cmp__label">{row.label}</span>
            {chosen.map(product => (
              <span key={product.id} className={`c-sm-cmp__cell${tone(row, product)}`}>
                {row.value(product)}
              </span>
            ))}
          </div>
        ))}
      </div>

      {chosen.length < MAX && others.length > 0 ? (
        <section className="c-sm-add">
          <h2 className="c-sm-add__title">{`Add another ${category?.toLowerCase() ?? 'product'}`}</h2>
          <ul className="c-sm-add__list">
            {others.slice(0, 8).map(product => (
              <li key={product.id}>
                <button type="button" className="c-sm-option" onClick={() => setIds(list => [...list, product.id])}>
                  <ProductPhoto product={product} className="c-sm-option__photo" />
                  <span className="c-sm-option__text">
                    <span className="c-sm-option__name">{product.name}</span>
                    <span className="c-sm-option__sub">{[product.brand, product.price].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="c-sm-option__add">Add</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

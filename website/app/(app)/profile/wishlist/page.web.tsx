'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DEFAULT_MARKET } from '@/clara/api/config';
import { checkStock } from '@/clara/api/endpoints';
import { getSession } from '@/clara/api/session';
import type { Product } from '@/clara/data/products';
import { useCart } from '@/clara/store/CartContext';
import { useCatalog } from '@/clara/store/CatalogContext';
import { useWishlist } from '@/clara/store/WishlistContext';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { ProductCard, ProductPhoto } from '@/web/ui/cards';
import { Button, EmptyState, Icon, ICONS, PageHead, Stars } from '@/web/ui/kit';

/** The app's WishlistScreen: saved products, with a note when one is back in stock. */
export default function WishlistPage() {
  return (
    <AppShell>
      <Wishlist />
    </AppShell>
  );
}

function Wishlist() {
  const wishlist = useWishlist();
  const { add } = useCart();
  const { find, reload } = useCatalog();
  const savedIds = new Map<string, string[]>();
  const saved = wishlist.ids.flatMap(id => {
    const product = find(id);
    if (!product) return [] as Product[];
    const ids = savedIds.get(product.id);
    savedIds.set(product.id, [...(ids ?? []), id]);
    return ids ? [] : [product];
  });
  const unsave = (product: Product) => (savedIds.get(product.id) ?? [product.id]).forEach(id => wishlist.toggle(id));
  const [backInStock, setBackInStock] = useState<string[]>([]);
  useEffect(() => {
    const ids = wishlist.ids.filter(id => !!find(id));
    if (!getSession() || ids.length === 0) return;
    let live = true;
    checkStock(ids, DEFAULT_MARKET)
      .then(result => {
        if (!live || !result?.checked) return;
        const back: string[] = [];
        let changed = false;
        for (const item of result.items) {
          const shown = find(item.product_id);
          if (!shown) continue;
          const nowInStock = item.in_stock !== false;
          if (nowInStock !== (shown.inStock !== false) || (item.amount !== null && Number(item.amount) !== shown.amount)) changed = true;
          if (nowInStock && shown.inStock === false) back.push(shown.name);
        }
        setBackInStock(back);
        if (changed) reload();
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // Checked once on arrival, like the app's focus check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="c-page">
      <PageHead eyebrow="Saved for later" title="Wishlist" back="phone" fallback={routes.profile} />
      {saved.length > 0 ? <p className="c-list-count">{`${saved.length} saved product${saved.length === 1 ? '' : 's'}`}</p> : null}
      {backInStock.length > 0 ? (
        <p className="c-banner" role="status">{`Back in stock: ${backInStock.join(', ')}. You can add ${backInStock.length === 1 ? 'it' : 'them'} to your cart now.`}</p>
      ) : null}
      {saved.length === 0 ? (
        <EmptyState icon={ICONS.heart} title="Your wishlist is empty" body="Select the heart on a product to save it here." action="Browse products" href={routes.shop} />
      ) : (
        <>
          {/* Phones keep the app's product cards; a computer lists them as rows, like the cart. */}
          <div className="c-grid c-wishlist">
            {saved.map(product => (
              <ProductCard key={product.id} product={product} liked onToggleLike={() => unsave(product)} onAdd={() => add(product.id)} href={routes.product(product.id)} />
            ))}
          </div>
          <div className="c-wishrows">
            {saved.map(product => (
              <WishRow key={product.id} product={product} onRemove={() => unsave(product)} onAdd={() => add(product.id)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** A saved product as a row: photo, brand, name and rating, price, then Add to cart and Remove. */
function WishRow({ product, onRemove, onAdd }: { product: Product; onRemove: () => void; onAdd: () => void }) {
  const href = routes.product(product.id);
  return (
    <article className="c-cartline c-wishrow">
      <Link href={href} className="c-cartline__photo" tabIndex={-1} aria-hidden="true">
        <ProductPhoto product={product} />
      </Link>
      <div className="c-cartline__info">
        {product.brand ? <p className="c-kicker">{product.brand}</p> : null}
        <Link href={href} className="c-cartline__name">
          {product.name}
        </Link>
        {product.rating ? <Stars value={product.rating} count={product.reviews} /> : null}
      </div>
      <p className="c-wishrow__price">
        <span className="c-price">{product.price}</span>
        {product.was ? <span className="c-was">{product.was}</span> : null}
      </p>
      {product.inStock === false ? (
        <span className="c-badge c-badge--muted c-wishrow__out">Out of stock</span>
      ) : (
        <Button size="sm" className="c-wishrow__add" onClick={onAdd}>
          Add to cart
        </Button>
      )}
      <button type="button" className="c-icon-btn" aria-label={`Remove ${product.name} from wishlist`} title="Remove" onClick={onRemove}>
        <Icon paths={ICONS.trash} size={20} />
      </button>
    </article>
  );
}

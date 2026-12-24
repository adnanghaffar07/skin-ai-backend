'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { track } from '@/clara/analytics/track';
import { benefitLines, detailSections } from '@/clara/catalog/fromApi';
import { useProductDetail } from '@/clara/catalog/useProductDetail';
import { showAlert } from '@/clara/components/common/AppAlert';
import type { ProductSection } from '@/clara/data/products';
import { useFindings } from '@/clara/hooks/useFindings';
import { useShelf } from '@/clara/hooks/useShelf';
import { explain, forYourSkin } from '@/clara/profile/recommend';
import { useSkinProfile } from '@/clara/profile/useSkinProfile';
import { useCart } from '@/clara/store/CartContext';
import { useCatalog } from '@/clara/store/CatalogContext';
import { usePlan } from '@/clara/store/PlanContext';
import { useWishlist } from '@/clara/store/WishlistContext';
import { useAccountGate } from '@/web/hooks';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { Heart, ProductPhoto } from '@/web/ui/cards';
import { Accordion, BackButton, Button, Icon, ICONS, Stepper } from '@/web/ui/kit';

/** The app's ProductDetailScreen: photo, price, why it suits the person, details, quantity and cart. */
export default function ProductPage() {
  return (
    <AppShell>
      <ProductDetail />
    </AppShell>
  );
}

function ProductDetail() {
  const id = useSearchParams().get('id') ?? '';
  const router = useRouter();
  const product = useCatalog().find(id);
  const { status } = useCatalog();
  const { detail, loading, failed, retry } = useProductDetail(id);
  const profile = useSkinProfile();
  const { readings } = useFindings();
  const { plan } = usePlan();
  const forSkin = useMemo(() => (product ? forYourSkin(product, profile, readings) : []), [product, profile, readings]);
  const wellnessTip = useMemo(
    () => [...(plan?.products ?? []), ...(plan?.best_products ?? [])].find(item => item.product_id === id)?.guidance?.wellness_tip ?? null,
    [plan, id],
  );
  const [open, setOpen] = useState<string | null>('why');
  useEffect(() => {
    if (!id) return;
    track('first_product_viewed');
    track('product_viewed', { product_id: id });
  }, [id]);
  const sections = useMemo<ProductSection[]>(() => {
    if (!product) return [];
    const { reasons, cautions } = explain(product, profile, readings);
    const own = detail ? detailSections(detail) : [];
    const why: ProductSection[] =
      reasons.length || cautions.length || wellnessTip
        ? [
            {
              id: 'why',
              title: reasons.length || wellnessTip ? 'Why it’s picked for you' : 'What to know for your skin',
              body: [...reasons, ...(wellnessTip ? [wellnessTip] : []), ...cautions.map(line => `Note: ${line}`)].join('\n'),
            },
          ]
        : [{ id: 'why', title: 'Why it’s picked for you', body: 'It is a good everyday option for your routine. Answer the skin questions to get picks matched to you.' }];
    if (!detail) {
      own.push({ id: 'loading', title: 'Ingredients and how to use', body: loading ? 'Loading…' : failed ? 'Couldn’t load the details. Select to try again.' : 'No more details for this product yet.' });
    }
    return [...why, ...own];
  }, [product, profile, readings, detail, loading, failed, wellnessTip]);
  const benefits = benefitLines(detail?.benefits ?? null);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const addedHere = useRef(false);
  const addedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (addedTimer.current) clearTimeout(addedTimer.current);
  }, []);
  const { add } = useCart();
  const wishlist = useWishlist();
  const shelf = useShelf();
  const { requireAccount } = useAccountGate();
  const [shelving, setShelving] = useState(false);

  if (!product) {
    if (status === 'loading') return null;
    return (
      <div className="c-page c-narrow">
        <BackButton fallback={routes.shop} />
        <h1 className="c-h2" style={{ marginTop: 24 }}>
          This product isn’t available
        </h1>
        <p className="c-body">It may no longer be sold here. Browse the shop for similar products.</p>
        <Button href={routes.shop}>Go to the shop</Button>
      </div>
    );
  }

  const liked = wishlist.has(product.id);
  const addToShelf = async () => {
    if (!requireAccount('Your skincare shelf is kept with your account.')) return;
    setShelving(true);
    try {
      await shelf.add({ product_id: product.id });
    } catch (error) {
      showAlert('Not added', error instanceof Error && error.message ? error.message : 'Check your connection and try again.');
    } finally {
      setShelving(false);
    }
  };
  const addToCart = () => {
    add(product.id, qty);
    addedHere.current = true;
    setAdded(true);
    if (addedTimer.current) clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => setAdded(false), 1500);
  };
  const buyNow = () => {
    if (!addedHere.current) add(product.id, qty);
    router.push(routes.cart);
  };

  return (
    <div className="c-page c-pdp">
      <div className="c-pdp__top">
        <BackButton fallback={routes.shop} />
        <Heart liked={liked} onToggle={() => wishlist.toggle(product.id)} className="c-heart c-heart--static c-on-phone-flex" />
      </div>
      <div className="c-two c-pdp__grid">
        <div className="c-pdp__gallery">
          <div className="c-pdp__photo">
            <ProductPhoto product={product} />
            {product.origin ? <span className="c-pcard__origin">{product.origin}</span> : null}
            <Heart liked={liked} onToggle={() => wishlist.toggle(product.id)} className="c-heart c-pdp__heart" />
          </div>
        </div>
        <div className="c-pdp__info">
          <div className="c-pdp__head">
          <p className="c-kicker">{detail?.brand ?? product.brand}</p>
          <h1 className="c-h2 c-pdp__name">{product.name}</h1>
          <p className="c-pdp__price">
            <span className="c-price c-price--lg">{product.price}</span>
            {product.was ? <span className="c-was">{product.was}</span> : null}
          </p>
          <p className={`c-small c-pdp__stock${product.inStock === false ? ' c-danger' : product.inStock ? ' is-in' : ''}`}>
            {[product.sponsored ? 'Sponsored' : null, product.inStock === false ? 'Out of stock' : product.inStock ? 'In stock' : null, 'Sold by Clara'].filter(Boolean).join(' · ')}
          </p>
          <Link href={routes.reviews(product.id)} className="c-rating c-pdp__rating">
            <svg width={14} height={14} viewBox="0 0 24 24" fill="#FCAF23" aria-hidden="true">
              <path d={ICONS.star[0]} />
            </svg>
            {product.rating ? (
              <>
                {product.rating} <small>{product.reviews.replace(')', ' reviews)')}</small>
              </>
            ) : (
              <small>No ratings yet</small>
            )}
          </Link>
          </div>
          {forSkin.length > 0 ? (
            <div className="c-forskin">
              <p className="c-card__title">For your skin</p>
              <div className="c-chips c-chips--wrap">
                {forSkin.map(name => (
                  <span key={name} className="c-tag">
                    {name}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          {benefits.length > 0 ? (
            <>
              <h2 className="c-h3">Key benefits</h2>
              <ul className="c-ticks">
                {benefits.map(text => (
                  <li key={text}>
                    <Icon paths={ICONS.check} size={14} stroke={2} /> {text}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <div className="c-pdp__acc">
            {sections.map(section => (
              <Accordion
                key={section.id}
                title={section.title}
                open={open === section.id}
                onToggle={() => {
                  if (section.id === 'loading' && failed) retry();
                  setOpen(open === section.id ? null : section.id);
                }}>
                {section.body}
              </Accordion>
            ))}
          </div>
          <div className="c-pdp__buy">
            {product.inStock === false ? (
              <Button block variant={liked ? 'outline' : 'primary'} aria-pressed={liked} onClick={() => wishlist.toggle(product.id)}>
                <Icon paths={ICONS.heart} size={18} />
                {liked ? 'Remove from wishlist' : 'Add to wishlist'}
              </Button>
            ) : (
              <>
                <div className="c-pdp__qty">
                  <span className="c-pdp__qty-label c-on-wide">Quantity</span>
                  <Stepper value={qty} onChange={setQty} label={product.name} />
                </div>
                <div className="c-btnrow c-pdp__actions">
                  <Button onClick={addToCart}>{added ? 'Added to cart' : 'Add to cart'}</Button>
                  <Button variant="outline" onClick={buyNow}>
                    Buy now
                  </Button>
                </div>
              </>
            )}
          </div>
          <div className="c-pdp__links">
            <Link href={routes.compare([product.id])} className="c-link">
              Compare with similar products
            </Link>
            {shelf.has(product.id) ? (
              <span className="c-small">On your skincare shelf</span>
            ) : (
              <button type="button" className="c-link" disabled={shelving} onClick={addToShelf}>
                {shelving ? 'Adding…' : 'I already have this'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

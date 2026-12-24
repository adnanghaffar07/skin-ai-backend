'use client';
import { track } from '@/clara/analytics/track';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MAX_QTY, toMoney, useCart } from '@/clara/store/CartContext';
import { useAccountGate } from '@/web/hooks';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { ProductPhoto, SummaryRow } from '@/web/ui/cards';
import { Button, EmptyState, ICONS, Icon, Img, Stepper } from '@/web/ui/kit';

/** The app's CartScreen: products in the cart, the subtotal, and checkout (which needs an account). */
export default function CartPage() {
  return (
    <AppShell>
      <Cart />
    </AppShell>
  );
}

function Cart() {
  const router = useRouter();
  const { lines, unavailable, subtotal, setQty, remove } = useCart();
  const takeOut = (id: string) => {
    track('cart_removed', { product_id: id });
    remove(id);
  };
  const { requireAccount } = useAccountGate();
  const empty = lines.length === 0 && unavailable.length === 0;
  const blocked = unavailable.length > 0;

  return (
    <div className="c-page">
      <header className="c-home__head">
        <div>
          <p className="c-eyebrow">Shop</p>
          <h1 className="c-h1">Your Cart</h1>
        </div>
      </header>
      {empty ? (
        <EmptyState icon={ICONS.bag} title="Your cart is empty" body="Products you add will show up here." action="Browse products" href={routes.shop} />
      ) : (
        <div className="c-two c-cart">
          <div className="c-stack c-cart__lines">
            {lines.map(line => (
              <div key={line.product.id} className="c-cartline">
                <Link href={routes.product(line.product.id)} className="c-cartline__photo">
                  <ProductPhoto product={line.product} />
                </Link>
                <div className="c-cartline__info">
                  <p className="c-kicker">{line.product.brand}</p>
                  <Link href={routes.product(line.product.id)} className="c-cartline__name">
                    {line.product.name}
                  </Link>
                  <p className="c-price">{toMoney(line.product.amount * line.qty)}</p>
                  <Stepper value={line.qty} max={MAX_QTY} onChange={qty => setQty(line.product.id, qty)} label={line.product.name} />
                </div>
                <button type="button" className="c-icon-btn" aria-label={`Remove ${line.product.name}`} onClick={() => takeOut(line.product.id)}>
                  <Icon paths={ICONS.trash} size={20} />
                </button>
              </div>
            ))}
            {unavailable.map(line => (
              <div key={line.id} className="c-cartline is-unavailable">
                <span className="c-cartline__photo">{line.photo ? <Img source={{ uri: line.photo }} alt="" /> : null}</span>
                <div className="c-cartline__info">
                  <p className="c-cartline__name">{line.name}</p>
                  <p className="c-small c-danger">{line.reason === 'gone' ? 'No longer sold' : 'Out of stock right now'}</p>
                </div>
                <button type="button" className="c-icon-btn" aria-label={`Remove ${line.name}`} onClick={() => takeOut(line.id)}>
                  <Icon paths={ICONS.trash} size={20} />
                </button>
              </div>
            ))}
          </div>
          <div className="c-card c-sticky c-cart__summary">
            <h2 className="c-cart__title c-on-wide">Order summary</h2>
            <SummaryRow label="Subtotal" value={toMoney(subtotal)} />
            <SummaryRow label="Delivery" value="At checkout" />
            <SummaryRow label="Total" value={toMoney(subtotal)} strong />
            {blocked ? (
              <p className="c-small c-danger" style={{ marginTop: 12 }}>
                {unavailable.length === 1 ? 'One product can’t be ordered right now. Remove it to check out.' : `${unavailable.length} products can’t be ordered right now. Remove them to check out.`}
              </p>
            ) : null}
            <Button
              block
              style={{ marginTop: 16 }}
              disabled={blocked || lines.length === 0}
              onClick={() => requireAccount('Checking out needs an account, so your order and delivery details are kept safely.') && router.push(routes.checkout)}>
              Proceed to checkout
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

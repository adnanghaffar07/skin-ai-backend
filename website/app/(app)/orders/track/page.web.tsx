'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { productFromOrderItem } from '@/clara/catalog/fromApi';
import { deliveryOption } from '@/clara/data/checkout';
import type { Order } from '@/clara/store/OrdersContext';
import { dayMonthYear } from '@/clara/utils/dates';
import { site } from '@/config/site';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { ProductPhoto } from '@/web/ui/cards';
import { Icon, ICONS, PageHead } from '@/web/ui/kit';
import { BuyAgainButton, OrderBadge, orderMoney, PendingButtons, shippingMoney, STATUS_ICONS, statusOf, useLiveOrders, useOrderActions } from '@/web/ui/orders';

const day = (iso: string | null) => (iso ? dayMonthYear(new Date(iso)) : '');

/** On the progress line the year is left out; the date the order was placed shows it above. */
const shortDay = (iso: string | null) => (iso ? `${new Date(iso).getDate()} ${new Date(iso).toLocaleDateString('en-US', { month: 'short' })}` : '');

const STATUS_TEXT: Record<Order['status'], { headline: string; detail: string }> = {
  pending_payment: { headline: 'Waiting for your payment', detail: 'Complete payment to confirm your order.' },
  paid: { headline: 'Order confirmed', detail: 'We are getting your order ready.' },
  ordered_from_store: { headline: 'Being prepared', detail: 'We are getting your order ready to ship.' },
  shipped: { headline: 'On its way', detail: 'Your order has shipped and is on its way to you.' },
  delivered: { headline: 'Delivered', detail: 'Your order has been delivered. Enjoy your products!' },
  cancelled: { headline: 'Cancelled', detail: 'This order was cancelled.' },
  refunded: { headline: 'Refunded', detail: 'This order was refunded.' },
};

type Stage = { label: string; icon: string[]; date: string; state: 'done' | 'current' | 'next' };

/** The stages the order system records. A cancelled or refunded order shows only what happened, then how it ended. */
function stagesOf(order: Order): Stage[] {
  const all = [
    { label: 'Placed', icon: STATUS_ICONS.placed, date: shortDay(order.created_at) },
    { label: 'Confirmed', icon: STATUS_ICONS.confirmed, date: shortDay(order.paid_at) },
    { label: 'Processing', icon: STATUS_ICONS.processing, date: shortDay(order.ordered_from_store_at) },
    { label: 'Shipped', icon: STATUS_ICONS.shipped, date: shortDay(order.shipped_at) },
    { label: 'Delivered', icon: STATUS_ICONS.delivered, date: shortDay(order.delivered_at) },
  ];
  const { group, word, icon } = statusOf(order);
  if (group === 'cancelled') return [...all.filter(stage => stage.date).map(stage => ({ ...stage, state: 'done' as const })), { label: word, icon: word === 'Cancelled' ? ICONS.close : icon, date: shortDay(order.cancelled_at), state: 'current' }];
  const reached = order.status === 'pending_payment' ? 0 : order.status === 'delivered' ? 4 : order.status === 'shipped' ? 3 : order.status === 'ordered_from_store' ? 2 : 1;
  return all.map((stage, index) => ({ ...stage, state: index < reached || reached === 4 ? 'done' : index === reached ? 'current' : 'next' }));
}

const SAID = { done: 'completed', current: 'current', next: 'not yet' };

/** The app's TrackOrderScreen: where the order is, what is in it, what it cost and where it goes. */
export default function TrackOrderPage() {
  return (
    <AppShell>
      <TrackOrder />
    </AppShell>
  );
}

function TrackOrder() {
  const id = useSearchParams().get('id') ?? '';
  const { orders, loading, failed, refresh } = useLiveOrders();
  const actions = useOrderActions();
  const order = orders.find(item => item.id === id);
  if (!order) {
    return (
      <div className="c-page c-narrow">
        <PageHead eyebrow="My Orders" title="Your order" back fallback={routes.myOrders} />
        <p className="c-body">{loading || !failed ? 'Loading your order…' : 'This order could not be loaded. Check your connection.'}</p>
        {failed && !loading ? (
          <button type="button" className="c-link" onClick={() => refresh()}>
            Try again
          </button>
        ) : null}
      </div>
    );
  }
  const { group } = statusOf(order);
  const option = deliveryOption(order.shipping_option);
  const onTheWay = group === 'confirmed';
  const { headline, detail } = STATUS_TEXT[order.status] ?? { headline: 'Order update', detail: 'We will let you know as soon as anything changes.' };
  const payment = order.status === 'refunded' ? 'Refunded' : order.paid_at ? `Paid on ${day(order.paid_at)}` : group === 'cancelled' ? 'Not charged' : 'Waiting for payment';
  const details = [
    { label: 'Recipient', value: order.full_name },
    { label: 'Address', value: order.shipping_address },
    { label: 'Phone', value: order.phone },
    { label: 'Shipping method', value: option ? `${option.title}${onTheWay ? ` · ${option.eta}` : ''}` : '' },
    { label: 'Courier', value: order.carrier ?? (order.status === 'shipped' ? 'Added when the courier scans it' : '') },
    { label: 'Tracking number', value: order.tracking_number ?? '' },
    { label: 'Note for the courier', value: order.delivery_note ?? '' },
  ].filter(row => row.value.trim());

  return (
    <div className="c-page c-narrow c-orderpage">
      <PageHead eyebrow="My Orders" title="Your order" back fallback={routes.myOrders} />
      <div className="c-orderpage__meta">
        <strong className="c-orderpage__number">{`Order #${order.number}`}</strong>
        <OrderBadge order={order} />
        <span className="c-small">{`Placed on ${day(order.created_at)}`}</span>
      </div>
      <div className="c-orderpage__grid">
        <div className="c-orderpage__col">
          <section className="c-card" aria-labelledby="order-progress">
            <h2 id="order-progress" className="c-card__title">
              Order progress
            </h2>
            <ol className="c-stages">
              {stagesOf(order).map(stage => (
                <li key={stage.label} className={`c-stages__item is-${stage.state}${group === 'cancelled' && stage.state === 'current' ? ' is-stopped' : ''}`} aria-current={stage.state === 'current' ? 'step' : undefined}>
                  <span className="c-stages__dot" aria-hidden="true">
                    <Icon paths={stage.icon} size={16} stroke={1.8} />
                  </span>
                  <span className="c-stages__text">
                    <span className="c-stages__label">{stage.label}</span>
                    <span className="c-sr">{`, ${SAID[stage.state]}`}</span>
                    {stage.date ? <span className="c-stages__date">{stage.date}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
            <div className="c-orderpage__now">
              <div>
                <p className="c-orderpage__headline">{headline}</p>
                <p className="c-small">{[detail, onTheWay && option ? `Estimated delivery: ${option.eta.replace(/^Next/, 'next')}.` : ''].filter(Boolean).join(' ')}</p>
              </div>
              {group === 'pending' || group === 'delivered' ? (
                <div className="c-orderpage__actions">{group === 'pending' ? <PendingButtons order={order} actions={actions} /> : <BuyAgainButton order={order} />}</div>
              ) : null}
            </div>
          </section>
          <section className="c-card" aria-labelledby="order-items">
            <h2 id="order-items" className="c-card__title">
              Items in your order
            </h2>
            <ul className="c-orderitems">
              {order.items.map(item => {
                const product = productFromOrderItem(item, order.currency_code);
                return (
                  <li key={item.product_id}>
                    <Link href={routes.product(item.product_id)} className="c-orderitems__row">
                      <span className="c-cartline__photo">
                        <ProductPhoto product={product} />
                      </span>
                      <span className="c-orderitems__text">
                        <span className="c-orderitems__name">{product.name}</span>
                        {product.brand ? <span className="c-small">{product.brand}</span> : null}
                        <span className="c-small">{`Qty ${item.quantity} · ${orderMoney(order, item.unit_amount)} each`}</span>
                      </span>
                      <span className="c-orderitems__sum">{orderMoney(order, item.line_amount)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
        <div className="c-orderpage__col">
          <section className="c-card" aria-labelledby="order-delivery">
            <h2 id="order-delivery" className="c-card__title">
              Delivery details
            </h2>
            <dl className="c-facts">
              {details.map(row => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="c-card" aria-labelledby="order-summary">
            <h2 id="order-summary" className="c-card__title">
              Payment summary
            </h2>
            <dl className="c-sums">
              <div>
                <dt>Subtotal</dt>
                <dd>{orderMoney(order, order.subtotal_amount)}</dd>
              </div>
              <div>
                <dt>Shipping</dt>
                <dd>{shippingMoney(order)}</dd>
              </div>
              <div className="c-sums__total">
                <dt>Total</dt>
                <dd>{orderMoney(order, order.total_amount)}</dd>
              </div>
              <div>
                <dt>Payment</dt>
                <dd>{payment}</dd>
              </div>
            </dl>
          </section>
          {/* Shown once the site has a support address (src/config/site.ts). */}
          {site.contactEmail ? (
            <section className="c-card" aria-labelledby="order-help">
              <h2 id="order-help" className="c-card__title">
                Need help with your order?
              </h2>
              <p className="c-small c-orderpage__help">Write to us and we will look into it. Your order number is already in the email.</p>
              <a className="c-btn c-btn--outline c-btn--sm c-btn--block" href={`mailto:${site.contactEmail}?subject=${encodeURIComponent(`Order #${order.number}`)}`}>
                Contact support
              </a>
            </section>
          ) : null}
        </div>
      </div>
      {actions.dialog}
    </div>
  );
}

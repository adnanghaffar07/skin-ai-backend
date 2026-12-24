'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { KeyboardEvent, useEffect, useState } from 'react';
import { productFromOrderItem } from '@/clara/catalog/fromApi';
import { deliveryOption } from '@/clara/data/checkout';
import type { Order } from '@/clara/store/OrdersContext';
import { dayMonthYear } from '@/clara/utils/dates';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { ProductPhoto } from '@/web/ui/cards';
import { Button, EmptyState, Icon, ICONS, PageHead } from '@/web/ui/kit';
import { BuyAgainButton, GROUPS, OrderBadge, orderMoney, PendingButtons, shippingMoney, statusOf, useLiveOrders, useOrderActions } from '@/web/ui/orders';

/** The one line that matters for this order now. */
function statusNote(order: Order) {
  const eta = deliveryOption(order.shipping_option)?.eta;
  if (order.status === 'pending_payment') return 'Complete payment to confirm your order';
  if (order.status === 'delivered') return order.delivered_at ? `Delivered on ${dayMonthYear(new Date(order.delivered_at))}` : '';
  if (order.status === 'cancelled') return order.cancelled_at ? `Cancelled on ${dayMonthYear(new Date(order.cancelled_at))}` : '';
  if (statusOf(order).group !== 'confirmed' || !eta) return '';
  return /^\d/.test(eta) ? `Arrives in ${eta}` : `Arrives ${eta.toLowerCase()}`;
}

/** The app's MyOrdersScreen: every order, its items and status, with tracking and cancelling an unpaid one. */
export default function MyOrdersPage() {
  return (
    <AppShell>
      <MyOrders />
    </AppShell>
  );
}

function MyOrders() {
  const live = useLiveOrders();
  const orders = live.orders.filter(order => !(order.status === 'cancelled' && !order.paid_at));
  const groups = GROUPS.map(group => ({ ...group, list: orders.filter(order => statusOf(order).group === group.id) }));
  // The chosen type lives in the address (?status=), so Back and refresh keep it. Without one, what needs paying comes first.
  const router = useRouter();
  const tabs = [{ id: 'all', label: 'All', count: orders.length }, ...groups.filter(group => group.id !== 'cancelled' || group.list.length > 0).map(group => ({ id: group.id as string, label: group.id === 'cancelled' ? 'Cancelled' : group.title, count: group.list.length }))];
  const asked = useSearchParams().get('status');
  const tab = tabs.some(item => item.id === asked) ? asked! : groups[0].list.length > 0 ? 'pending' : 'all';
  const choose = (id: string) => router.replace(`${routes.myOrders}?status=${id}`, { scroll: false });
  useEffect(() => {
    const row = document.querySelector('.c-tabs');
    const chosen = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (row && chosen) row.scrollLeft = chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
  }, [tab]);
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = tabs.findIndex(item => item.id === tab);
    const to = { ArrowRight: (at + 1) % tabs.length, ArrowLeft: (at - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    choose(tabs[to].id);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[to].focus();
  };
  const shown = groups.filter(group => (tab === 'all' ? group.list.length > 0 : group.id === tab));
  const waiting = orders.length === 0 && (live.loading || live.failed);
  const actions = useOrderActions();

  return (
    <div className="c-page c-narrow">
      <PageHead eyebrow="Your purchases" title="My Orders" back="phone" fallback={routes.profile} />
      {waiting ? (
        <div className="c-empty">
          <h2 className="c-h3">{live.loading ? 'Loading your orders…' : 'Orders could not be loaded'}</h2>
          {!live.loading ? (
            <>
              <p className="c-body">Check your connection and try again.</p>
              <Button onClick={() => live.refresh()}>Try again</Button>
            </>
          ) : null}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState icon={ICONS.truck} title="No orders yet" body="Orders you place will show up here." action="Start shopping" href={routes.shop} />
      ) : (
        <>
          <div className="c-tabs" role="tablist" aria-label="Order type" onKeyDown={onTabKey}>
            {tabs.map(item => (
              <button key={item.id} type="button" role="tab" id={`tab-${item.id}`} className="c-tabs__tab" aria-selected={item.id === tab} aria-controls="orders-panel" tabIndex={item.id === tab ? 0 : -1} onClick={() => choose(item.id)}>
                {item.label}
                <span className="c-tabs__count">{item.count}</span>
              </button>
            ))}
          </div>
          <div id="orders-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {shown.map(group =>
              group.list.length === 0 ? (
                <EmptyState key={group.id} icon={group.icon} title={group.none} body={group.hint} action="Start shopping" href={routes.shop} />
              ) : (
                <section key={group.id} className="c-ordergroup" aria-label={group.title}>
                  {tab === 'all' ? (
                    <h2 className="c-h3 c-ordergroup__title">
                      {group.title}
                      <span className="c-ordergroup__count">{group.list.length}</span>
                    </h2>
                  ) : null}
                  <div className="c-stack c-orders">
                    {group.list.map(order => (
                      <OrderCard key={order.id} order={order} actions={actions} />
                    ))}
                  </div>
                </section>
              ),
            )}
          </div>
        </>
      )}
      {actions.dialog}
    </div>
  );
}

const THUMBS = 3;

/**
 * One order. Phones show the app's card: number and date, the products, then the actions. A computer shows it as one
 * row, like a cart line: number and date, small photos with the products' names, status, total and the actions; the
 * item count opens the full product list under the row.
 */
function OrderCard({ order, actions }: { order: Order; actions: ReturnType<typeof useOrderActions> }) {
  const [open, setOpen] = useState(false);
  const products = order.items.map(item => ({ product: productFromOrderItem(item, order.currency_code), qty: item.quantity }));
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const { group } = statusOf(order);
  const note = statusNote(order);
  const delivery = shippingMoney(order);
  const details = routes.trackOrder(order.id);
  return (
    <div className={`c-card c-order c-order--${group}${open ? ' is-open' : ''}`}>
      <div className="c-order__head">
        <div className="c-order__id">
          <strong className="c-order__number">{`Order #${order.number}`}</strong>
          <p className="c-small c-order__meta">{dayMonthYear(new Date(order.created_at))}</p>
        </div>
        <div className="c-order__status">
          <OrderBadge order={order} />
          {note ? <p className="c-small">{note}</p> : null}
        </div>
        <div className="c-order__sum">
          <strong className="c-total c-order__total">{orderMoney(order, order.total_amount)}</strong>
          <span className="c-small c-on-wide">{`Delivery ${delivery}`}</span>
        </div>
      </div>
      <div className="c-order__brief">
        <div className="c-order__thumbs" aria-hidden="true">
          {products.slice(0, THUMBS).map(({ product }) => (
            <span key={product.id} className="c-order__thumb">
              <ProductPhoto product={product} />
            </span>
          ))}
          {products.length > THUMBS ? <span className="c-order__thumb c-order__thumb--more">{`+${products.length - THUMBS}`}</span> : null}
        </div>
        <div className="c-order__names">
          <p className="c-order__first">{products.map(({ product }) => product.name).join(', ')}</p>
          <button type="button" className="c-link c-order__toggle" aria-expanded={open} aria-controls={`order-items-${order.id}`} onClick={() => setOpen(value => !value)}>
            {`${count} item${count === 1 ? '' : 's'}`}
            <Icon paths={ICONS.down} size={14} stroke={2} />
          </button>
        </div>
      </div>
      <div id={`order-items-${order.id}`} className="c-stack c-order__items">
        {products.map(({ product, qty }) => (
          <Link key={product.id} href={routes.product(product.id)} className="c-cartline c-cartline--flat">
            <span className="c-cartline__photo">
              <ProductPhoto product={product} />
            </span>
            <span className="c-cartline__info">
              <span className="c-cartline__name">{product.name}</span>
              <span className="c-small">{`Qty ${qty}`}</span>
            </span>
          </Link>
        ))}
      </div>
      <div className="c-order__foot">
        <p className="c-small c-on-phone">{`Items ${orderMoney(order, order.subtotal_amount)}  ·  Delivery ${delivery}`}</p>
        {group === 'pending' ? (
          <PendingButtons order={order} actions={actions} />
        ) : group === 'confirmed' ? (
          <Button block size="sm" href={details} className="c-order__track">
            Track order
          </Button>
        ) : (
          <>
            <Button block size="sm" variant="outline" href={details} className="c-order__track">
              View details
            </Button>
            {group === 'delivered' ? <BuyAgainButton order={order} /> : null}
          </>
        )}
      </div>
    </div>
  );
}

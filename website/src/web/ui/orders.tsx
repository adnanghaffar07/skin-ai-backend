'use client';
import { ReactNode, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { track } from '@/clara/analytics/track';
import { cancelOrder, getOrder, payOrder, ServerOrder } from '@/clara/api/endpoints';
import { showAlert } from '@/clara/components/common/AppAlert';
import { useCart } from '@/clara/store/CartContext';
import { useCatalog } from '@/clara/store/CatalogContext';
import { Order, useOrders } from '@/clara/store/OrdersContext';
import { useUser } from '@/clara/store/UserContext';
import { routes } from '../routes';
import { Button, Icon, ICONS } from './kit';
import PaymentDialog, { PayResult } from './PaymentDialog';

/** What My Orders and an order's own page share: the order types, their badge, money, and the actions each type allows. */

export type Group = 'pending' | 'confirmed' | 'delivered' | 'cancelled';

/** One line icon per status (24px grid, the app's icon style): the same in the status pill and on the progress line. */
export const STATUS_ICONS = {
  placed: ICONS.bag,
  pending: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7v5l3 2'],
  confirmed: ['M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76z', 'M9 12l2 2 4-4'],
  processing: ['M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z', 'M12 22V12', 'M3.3 7l8.7 5 8.7-5'],
  shipped: ICONS.truck,
  delivered: ['M16 16l2 2 4-4', 'M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14', 'M3.3 7l8.7 5 8.7-5', 'M12 22V12'],
  cancelled: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M15 9l-6 6', 'M9 9l6 6'],
  refunded: ['M9 14L4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'],
};

/** The order types, in the order they need attention. Each has its own words, icon and badge tone (design system). */
export const GROUPS: { id: Group; title: string; tone: string; icon: string[]; none: string; hint: string }[] = [
  { id: 'pending', title: 'Pending payment', tone: 'warning', icon: STATUS_ICONS.pending, none: 'No pending payments', hint: 'Orders you still need to pay for will show up here.' },
  { id: 'confirmed', title: 'Confirmed', tone: 'brand', icon: STATUS_ICONS.shipped, none: 'No confirmed orders yet', hint: 'Orders you have paid for will show up here until they arrive.' },
  { id: 'delivered', title: 'Delivered', tone: 'success', icon: STATUS_ICONS.delivered, none: 'No delivered orders yet', hint: 'Orders that have reached you will show up here.' },
  { id: 'cancelled', title: 'Cancelled and refunded', tone: 'muted', icon: STATUS_ICONS.cancelled, none: '', hint: '' },
];

const STATUS: Record<Order['status'], { group: Group; word: string; icon: string[] }> = {
  pending_payment: { group: 'pending', word: 'Pending payment', icon: STATUS_ICONS.pending },
  paid: { group: 'confirmed', word: 'Confirmed', icon: STATUS_ICONS.confirmed },
  ordered_from_store: { group: 'confirmed', word: 'Processing', icon: STATUS_ICONS.processing },
  shipped: { group: 'confirmed', word: 'Shipped', icon: STATUS_ICONS.shipped },
  delivered: { group: 'delivered', word: 'Delivered', icon: STATUS_ICONS.delivered },
  cancelled: { group: 'cancelled', word: 'Cancelled', icon: STATUS_ICONS.cancelled },
  refunded: { group: 'cancelled', word: 'Refunded', icon: STATUS_ICONS.refunded },
};
/** A status this version does not know yet is shown with the orders in progress. */
export const statusOf = (order: Order) => STATUS[order.status] ?? { group: 'confirmed' as const, word: 'Updated', icon: STATUS_ICONS.processing };

export function OrderBadge({ order }: { order: Order }) {
  const { group, word, icon } = statusOf(order);
  const { tone } = GROUPS.find(item => item.id === group)!;
  return (
    <span className={`c-badge c-badge--icon c-badge--${tone}`}>
      <Icon paths={icon} size={16} stroke={1.8} />
      {word}
    </span>
  );
}

export const orderMoney = (order: Order, value: string) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  const code = order.currency_code.toUpperCase();
  return code === 'USD' ? `$${amount.toFixed(2)}` : `${amount.toFixed(2)} ${code}`;
};
export const shippingMoney = (order: Order) => (Number(order.shipping_amount) > 0 ? orderMoney(order, order.shipping_amount) : 'Free');

/** How often an open order page asks for news while it is on screen. */
const POLL_MS = 30 * 1000;

/**
 * The app's useLiveOrders: the team moves an order along on the admin page, so the orders are read again when the page
 * opens, when the person comes back to the tab, and every 30 seconds while it is on screen.
 */
export function useLiveOrders() {
  const orders = useOrders();
  const { refresh } = orders;
  useEffect(() => {
    refresh();
    const timer = setInterval(() => AppState.currentState === 'active' && refresh(), POLL_MS);
    const subscription = AppState.addEventListener('change', state => state === 'active' && refresh());
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [refresh]);
  return orders;
}

/** Paying for or cancelling an order that still waits for payment. The page renders `dialog`. */
export function useOrderActions(): { cancelling: string | null; opening: string | null; completePayment: (order: Order) => void; confirmCancel: (order: Order) => void; dialog: ReactNode } {
  const live = useOrders();
  const [cancelling, setCancelling] = useState<string | null>(null);
  const { name, email } = useUser();
  // Paying for an order that is still waiting: the same payment sheet as checkout, with the saved cards first.
  const [paying, setPaying] = useState<ServerOrder | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const completePayment = async (order: Order) => {
    setOpening(order.id);
    try {
      const fresh = order.payment_sheet ? order : await payOrder(order.id);
      if (fresh.status !== 'pending_payment') {
        live.upsert(fresh);
        return;
      }
      if (!fresh.payment_sheet && fresh.checkout_url) {
        // Placed in an older way, on Stripe's own page: one way to pay per order.
        window.location.assign(fresh.checkout_url);
        return;
      }
      if (!fresh.payment_sheet) throw new Error('Payment for this order is not available right now. Try again in a little while.');
      setPaying(fresh);
    } catch (error) {
      showAlert('Payment could not be opened', error instanceof Error && error.message ? error.message : 'Check your connection and try again.');
    } finally {
      setOpening(null);
    }
  };
  const { items: inCart, clear: clearCart } = useCart();
  const onPaid = async (order: ServerOrder, result: PayResult) => {
    setPaying(null);
    if (result.kind === 'paid') {
      // The cart this order was placed from stays full until it is paid: empty it, unless it has changed since.
      const same = inCart.length === order.items.length && order.items.every(item => inCart.some(line => line.id === item.product_id && line.qty === item.quantity));
      if (same) clearCart();
      track('first_purchase');
      track('order_paid');
      try {
        live.upsert(await getOrder(order.id));
      } catch {
        live.refresh();
      }
      showAlert('Payment complete', `Thank you. Order #${order.number} is confirmed.`);
    } else if (result.kind === 'failed') showAlert('Payment did not go through', result.message);
  };
  const confirmCancel = (order: Order) =>
    showAlert(`Cancel order #${order.number}?`, 'It hasn’t been paid, so nothing was charged. You can order the products again any time.', [
      { text: 'Keep order', style: 'cancel' },
      {
        text: 'Cancel order',
        style: 'destructive',
        onPress: async () => {
          setCancelling(order.id);
          try {
            live.upsert(await cancelOrder(order.id));
          } catch (error) {
            showAlert('The order could not be cancelled', error instanceof Error && error.message ? error.message : 'Check your connection and try again.');
            live.refresh();
          } finally {
            setCancelling(null);
          }
        },
      },
    ]);
  return {
    cancelling,
    opening,
    completePayment,
    confirmCancel,
    dialog: paying ? <PaymentDialog order={paying} billing={{ name: name ?? '', email: email ?? '', phone: '' }} onDone={result => onPaid(paying, result)} /> : null,
  };
}

/** Cancel order and Complete payment, for an order that waits for payment. */
export function PendingButtons({ order, actions }: { order: Order; actions: Pick<ReturnType<typeof useOrderActions>, 'cancelling' | 'opening' | 'completePayment' | 'confirmCancel'> }) {
  const cancelling = actions.cancelling === order.id;
  const opening = actions.opening === order.id;
  return (
    <>
      <Button block size="sm" variant="danger-outline" className="c-order__cancel" disabled={cancelling} onClick={() => actions.confirmCancel(order)}>
        {cancelling ? 'Cancelling…' : 'Cancel order'}
      </Button>
      <Button block size="sm" className="c-order__pay" disabled={opening} onClick={() => actions.completePayment(order)}>
        {opening ? 'Opening…' : 'Complete payment'}
      </Button>
    </>
  );
}

/** Buy again: what is still sold goes in the cart (the cart link's own animation plays), then the button opens it. */
export function BuyAgainButton({ order }: { order: Order }) {
  const { add } = useCart();
  const { find } = useCatalog();
  const [bought, setBought] = useState(false);
  const buyAgain = () => {
    const sold = order.items.filter(item => {
      const product = find(item.product_id);
      return !!product && product.inStock !== false && product.amount > 0;
    });
    sold.forEach(item => add(item.product_id, item.quantity));
    if (sold.length) setBought(true);
    if (sold.length < order.items.length) {
      const missing = order.items.filter(item => !sold.includes(item)).map(item => item.name).join(', ');
      showAlert(sold.length ? 'Some products were not added' : 'Not available right now', `Out of stock or no longer sold: ${missing}.`);
    }
  };
  return (
    <>
      {bought ? (
        <Button block size="sm" href={routes.cart} className="c-order__pay">
          View cart
        </Button>
      ) : (
        <Button block size="sm" className="c-order__pay" onClick={buyAgain}>
          Buy again
        </Button>
      )}
      <span className="c-sr" role="status">{bought ? 'Added to your cart' : ''}</span>
    </>
  );
}

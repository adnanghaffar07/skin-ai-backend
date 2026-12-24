'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { track } from '@/clara/analytics/track';
import { DEFAULT_MARKET } from '@/clara/api/config';
import { createOrder, getOrder, ServerOrder } from '@/clara/api/endpoints';
import { ApiError } from '@/clara/api/errors';
import { showAlert } from '@/clara/components/common/AppAlert';
import { deliveryFee, deliveryPrice, deliveryPromo, paymentChoices } from '@/clara/data/checkout';
import { toMoney, useCart } from '@/clara/store/CartContext';
import { clearCheckoutDraft } from '@/clara/store/checkoutDraft';
import { useNotifications } from '@/clara/store/NotificationsContext';
import { useOrders } from '@/clara/store/OrdersContext';
import { CheckoutDetails, clearCheckoutDetails, readCheckoutDetails } from '@/web/checkoutDetails';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { LegalText } from '@/web/ui/AuthLayout';
import { ProductPhoto, SummaryRow } from '@/web/ui/cards';
import { Button, Icon, ICONS, PageHead } from '@/web/ui/kit';
import PaymentDialog, { PayResult } from '@/web/ui/PaymentDialog';

const newAttempt = () => `order-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

function unavailableIds(details: unknown[]): string[] {
  return details.flatMap(detail => {
    const ids = (detail as { product_ids?: unknown } | null)?.product_ids;
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  });
}

/** The app's ReviewOrderScreen (with its PaymentSelect step folded in, as card is the only method): items, totals, terms, pay. */
export default function ReviewOrderPage() {
  return (
    <AppShell>
      <Review />
    </AppShell>
  );
}

function Review() {
  const router = useRouter();
  const [details] = useState<CheckoutDetails | null>(() => readCheckoutDetails());
  useEffect(() => {
    if (!details) router.replace(routes.checkout);
  }, [details, router]);
  if (!details) return null;
  return <ReviewOrder details={details} />;
}

function ReviewOrder({ details }: { details: CheckoutDetails }) {
  const router = useRouter();
  const { lines, subtotal, clear, remove } = useCart();
  const { upsert, checkout } = useOrders();
  const { add: notify } = useNotifications();
  const paymentLabel = details.cardLabel ?? paymentChoices.find(choice => choice.id === details.payment)?.label ?? 'Credit / Debit Card';
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState(false);
  const [order, setOrder] = useState<ServerOrder | null>(null);
  const [paying, setPaying] = useState<ServerOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const attempt = useRef(newAttempt());

  const price = deliveryPrice(details.shipping, checkout?.shipping_options);
  const shownSubtotal = order ? Number(order.subtotal_amount) : subtotal;
  const delivery = order ? Number(order.shipping_amount) : deliveryFee(price, shownSubtotal);
  const total = order ? Number(order.total_amount) : shownSubtotal + delivery;
  const saving = delivery === 0 ? (deliveryPromo(price, shownSubtotal)?.saving ?? 0) : 0;

  const alive = useRef(true);
  useEffect(() => {
    // Set again on mount: React's strict mode runs effects twice in development.
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const record = useCallback(
    (paid: ServerOrder) => {
      track('first_purchase');
      track('order_paid');
      upsert(paid);
      notify({ kind: 'order', title: 'Order placed', body: `Order #${paid.number} is paid. We will let you know when it ships.`, ref: paid.id });
      clear();
      clearCheckoutDraft();
      clearCheckoutDetails();
    },
    [upsert, notify, clear],
  );
  const finish = useCallback(
    (paid: ServerOrder) => {
      record(paid);
      router.replace(routes.orderPlaced(paid.id));
    },
    [record, router],
  );

  /** Stripe tells Clara about the payment within seconds, so ask a few times before giving up. */
  const checkPayment = useCallback(
    async (current: ServerOrder, tries = 5) => {
      setBusy(true);
      setMessage(null);
      try {
        for (let i = 0; i < tries; i += 1) {
          const latest = await getOrder(current.id);
          if (!alive.current) {
            if (latest.status !== 'pending_payment' && latest.status !== 'cancelled') record(latest);
            return;
          }
          setOrder(latest);
          if (latest.status !== 'pending_payment' && latest.status !== 'cancelled') {
            finish(latest);
            return;
          }
          if (latest.status === 'cancelled') {
            attempt.current = newAttempt();
            setOrder(null);
            setMessage('The payment page expired and no payment was taken. Place the order again to pay.');
            return;
          }
          await new Promise<void>(resolve => setTimeout(resolve, 2000));
        }
        if (alive.current) setMessage('We have not received the payment yet. If you paid, check again in a moment.');
      } catch (cause) {
        if (alive.current) setMessage(cause instanceof ApiError ? cause.message : 'Could not check the payment. Please try again.');
      } finally {
        if (alive.current) setBusy(false);
      }
    },
    [finish, record],
  );

  const onPaid = async (current: ServerOrder, result: PayResult) => {
    setPaying(null);
    if (result.kind === 'paid') await checkPayment(current);
    else if (result.kind === 'cancelled') setMessage('Payment cancelled. Your order is saved: select Pay to finish it.');
    else setMessage(result.message);
  };

  const placeOrder = async () => {
    if (!agreed) {
      setError(true);
      return;
    }
    if (!checkout?.checkout_enabled) {
      showAlert('Payment coming soon', 'Your order details are all set. Secure card payment is being connected and will be available shortly, so no order was placed and nothing was charged.');
      return;
    }
    if (order) {
      if (order.payment_sheet) setPaying(order);
      else if (order.checkout_url) window.location.assign(order.checkout_url);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const created = await createOrder(
        {
          items: lines.map(line => ({ product_id: line.product.id, quantity: line.qty })),
          shipping_option: details.shipping,
          market_code: DEFAULT_MARKET,
          full_name: details.name,
          email: details.email,
          phone: details.phone,
          shipping_address: details.address,
          shipping_country: details.country,
          delivery_note: details.note,
          payment_flow: checkout?.payment_sheet_enabled ? 'sheet' : 'page',
        },
        attempt.current,
      );
      setOrder(created);
      upsert({ ...created, payment_sheet: null });
      if (created.status !== 'pending_payment') finish(created);
      else if (created.payment_sheet) setPaying(created);
      else if (created.checkout_url) window.location.assign(created.checkout_url);
      else setMessage('The payment page could not be opened. Please try again.');
    } catch (cause) {
      const gone = cause instanceof ApiError && cause.code === 'PRODUCT_UNAVAILABLE' ? unavailableIds(cause.details ?? []) : [];
      if (gone.length > 0) {
        const names = lines.filter(line => gone.includes(line.product.id)).map(line => line.product.name);
        gone.forEach(remove);
        attempt.current = newAttempt();
        const left = lines.length - names.length;
        const what = names.length === 1 ? `${names[0]} is` : names.length > 1 ? `${names.join(', ')} are` : 'A product in your cart is';
        if (left > 0) setMessage(`${what} no longer sold, so we removed it from your order. Check the new total and place the order again.`);
        else {
          showAlert('No longer available', `${what} no longer sold, so we removed it from your cart. Your delivery details are kept for your next order.`);
          router.push(routes.cart);
        }
      } else {
        setMessage(cause instanceof ApiError ? cause.message : 'The order could not be placed. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="c-page c-narrow">
      <PageHead eyebrow="Checkout" title="Review and Place Order" back fallback={routes.checkout} />
      <div className="c-two">
        <div className="c-stack">
          {lines.map(line => (
            <div key={line.product.id} className="c-cartline">
              <span className="c-cartline__photo">
                <ProductPhoto product={line.product} />
              </span>
              <div className="c-cartline__info">
                <p className="c-kicker">{line.product.brand}</p>
                <p className="c-cartline__name">{line.product.name}</p>
                <p className="c-small">{`Qty ${line.qty}`}</p>
              </div>
              <span className="c-price">{toMoney(line.product.amount * line.qty)}</span>
            </div>
          ))}
          <div className="c-card">
            <p className="c-kicker">Delivering to</p>
            <p className="c-body" style={{ margin: 0 }}>
              <strong>{details.name}</strong>
              <br />
              {details.address}
              <br />
              {details.phone} · {details.email}
            </p>
          </div>
        </div>
        <div className="c-stack c-sticky">
          <div className="c-card">
            <SummaryRow label="Subtotal" value={toMoney(shownSubtotal)} />
            <SummaryRow label="Delivery Fee" value={toMoney(delivery)} />
            {saving > 0 ? <p className="c-small c-green">{`You saved ${toMoney(saving)}: free delivery on this order`}</p> : null}
            <SummaryRow label="Total" value={toMoney(total)} strong />
          </div>
          <h2 className="c-h3">Payment Method</h2>
          <div className="c-card c-paymethod">
            <Icon paths={['M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M3 10h18']} size={22} />
            <span>{paymentLabel}</span>
          </div>
          <label className={`c-agree${error && !agreed ? ' is-error' : ''}`}>
            <input
              type="checkbox"
              checked={agreed}
              onChange={event => {
                setAgreed(event.target.checked);
                setError(false);
              }}
            />
            <span className="c-agree__box" aria-hidden="true">
              {agreed ? <Icon paths={ICONS.check} size={14} stroke={2.2} /> : null}
            </span>
            <LegalText lead="I agree to the" />
          </label>
          {error && !agreed ? <p className="c-field__error">Please accept the terms to place your order.</p> : null}
          <Button block onClick={placeOrder} disabled={lines.length === 0 || busy}>
            {busy ? 'Please wait…' : order?.payment_sheet ? `Pay ${toMoney(total)}` : order ? 'Open payment page' : 'Place Order'}
          </Button>
          {order && !order.payment_sheet ? (
            <button type="button" className="c-link" disabled={busy} onClick={() => checkPayment(order, 1)}>
              {`I have paid, check order #${order.number}`}
            </button>
          ) : null}
          {message ? (
            <p className="c-body" role="status">
              {message}
            </p>
          ) : null}
        </div>
      </div>
      {paying ? <PaymentDialog order={paying} billing={{ name: details.name, email: details.email, phone: details.phone }} preferred={details.cardId} onDone={result => onPaid(paying, result)} /> : null}
    </div>
  );
}

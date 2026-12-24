'use client';
import { useState } from 'react';
import { track } from '@/clara/analytics/track';
import type { ServerOrder } from '@/clara/api/endpoints';
import { cardName } from '@/clara/data/cards';
import { toMoney } from '@/clara/store/CartContext';
import { localCardsForOrder, localMarkPaid } from '../localBackend';
import Dropdown from './Dropdown';
import { Button, Field } from './kit';
import { declineMessage, isTestCard, stripeFor, useStripeForm } from './payment/stripeForm';
import { checkTestCard, formatCardNumber, formatExpiry } from './payment/testCards';

export type PayResult = { kind: 'paid' } | { kind: 'cancelled' } | { kind: 'failed'; message: string };

type Props = {
  order: ServerOrder;
  billing: { name: string; email: string; phone: string };
  onDone: (result: PayResult) => void;
  /** The card chosen at checkout: a saved card's id, or 'new'. */
  preferred?: string;
};

/**
 * The web version of the app's Stripe payment sheet. With the real backend it charges the saved card chosen at checkout, or
 * shows Stripe's Payment Element for a new one. With the local demo backend it is a stand-in for the same sheet: it takes only Stripe's test
 * card numbers, answers as Stripe does for them, and keeps only a saved card's brand, last four digits and expiry.
 */
export default function PaymentDialog({ order, billing, onDone, preferred }: Props) {
  const sheet = order.payment_sheet!;
  const demo = sheet.publishable_key === 'pk_local';
  // Saved cards belong to the person's Stripe customer; without one on the payment they cannot be used, so the form opens.
  const [withSaved, setWithSaved] = useState(!demo && !!preferred && preferred !== 'new' && !!sheet.customer_id);
  const stripe = useStripeForm(demo || withSaved ? null : sheet, billing);
  const ready = demo || withSaved || stripe.ready;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = demo ? localCardsForOrder(order.id) : [];
  const [chosen, setChosen] = useState<string>(preferred === 'new' ? 'new' : saved.find(card => card.id === preferred)?.id ?? saved[0]?.id ?? 'new');
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [keep, setKeep] = useState(false);
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);

  const pay = async () => {
    setBusy(true);
    setError(null);
    if (demo) {
      setFieldError(null);
      if (chosen !== 'new') {
        await new Promise(resolve => setTimeout(resolve, 700));
        localMarkPaid(order.id);
        onDone({ kind: 'paid' });
        return;
      }
      const result = checkTestCard(number, expiry, cvc);
      await new Promise(resolve => setTimeout(resolve, 700));
      if (!result.ok) {
        setBusy(false);
        if (result.field === 'card') setError(result.message);
        else setFieldError({ field: result.field, message: result.message });
        return;
      }
      localMarkPaid(order.id, keep ? result.card : undefined);
      onDone({ kind: 'paid' });
      return;
    }
    const method = withSaved ? 'saved_card' : 'new_card';
    track('payment_started', { method });
    try {
      // The bank's own check (3D Secure), when it asks for one, opens over this page.
      const current = stripe.form.current;
      const { error: failure } =
        withSaved || !current
          ? await (await stripeFor(sheet.publishable_key)).confirmCardPayment(sheet.client_secret, { payment_method: preferred })
          : await current.stripe.confirmPayment({ elements: current.elements, redirect: 'if_required', confirmParams: { return_url: window.location.href } });
      if (!failure) {
        onDone({ kind: 'paid' });
        return;
      }
      track('payment_failed', { method, result: isTestCard(failure) ? 'test_card' : 'failed' });
      setError(declineMessage(failure, 'The payment did not go through. Please try again.'));
    } catch {
      track('payment_failed', { method, result: 'failed' });
      setError('The payment could not be started. Check your connection and try again.');
    }
    setBusy(false);
  };

  return (
    <div className="c-alert" role="dialog" aria-modal="true" aria-labelledby="pay-title">
      <div className="c-alert__card c-pay">
        <h2 className="c-alert__title" id="pay-title">
          {`Pay ${toMoney(Number(order.total_amount))}`}
        </h2>
        {demo ? (
          <div className="c-pay__demo">
            {saved.length ? (
              <Dropdown
                label="Pay with"
                value={chosen}
                onChange={setChosen}
                options={[
                  ...saved.map((card, index) => ({
                    value: card.id,
                    content: (
                      <>
                        <span className="c-ship__text">
                          <strong>{cardName(card)}</strong>
                          <span className="c-small">{`Expires ${String(card.exp_month).padStart(2, '0')}/${String(card.exp_year).slice(-2)}`}</span>
                        </span>
                        {index === 0 ? <span className="c-paycard__default">Default</span> : null}
                      </>
                    ),
                  })),
                  { value: 'new', content: <span className="c-ship__text"><strong>Use a new card</strong></span> },
                ]}
              />
            ) : null}
            {chosen === 'new' ? (
              <div className="c-pay__form">
                <Field
                  id="pay-number"
                  label="Card number"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  placeholder="1234 1234 1234 1234"
                  value={number}
                  onChange={e => setNumber(formatCardNumber(e.target.value))}
                  error={fieldError?.field === 'number' ? fieldError.message : undefined}
                />
                <div className="c-pay__row">
                  <Field id="pay-expiry" label="Expiry" inputMode="numeric" autoComplete="cc-exp" placeholder="MM / YY" value={expiry} onChange={e => setExpiry(formatExpiry(e.target.value))} error={fieldError?.field === 'expiry' ? fieldError.message : undefined} />
                  <Field id="pay-cvc" label="Security code" inputMode="numeric" autoComplete="cc-csc" placeholder="CVC" maxLength={4} value={cvc} onChange={e => setCvc(e.target.value.replace(/\D/g, ''))} error={fieldError?.field === 'cvc' ? fieldError.message : undefined} />
                </div>
                <label className="c-pay__keep">
                  <input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} />
                  Save this card for future payments
                </label>
              </div>
            ) : null}
          </div>
        ) : (
          <>
            {withSaved ? (
              <p className="c-body">
                {'Your saved card will be charged. '}
                <button type="button" className="c-link" disabled={busy} onClick={() => { setError(null); setWithSaved(false); }}>
                  Use a new card
                </button>
              </p>
            ) : (
              <div ref={stripe.mount} className="c-pay__element" />
            )}
          </>
        )}
        {error ?? stripe.loadError ? <p className="c-field__error" role="alert">{error ?? stripe.loadError}</p> : null}
        <div className="c-alert__buttons">
          <Button variant="outline" onClick={() => {
            if (!demo) track('payment_failed', { method: withSaved ? 'saved_card' : 'new_card', result: 'cancelled' });
            onDone({ kind: 'cancelled' });
          }} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={pay} disabled={!ready || busy}>
            {busy ? 'Please wait…' : 'Pay'}
          </Button>
        </div>
      </div>
    </div>
  );
}

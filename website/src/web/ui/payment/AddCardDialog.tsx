'use client';
import { FormEvent, useEffect, useState } from 'react';
import { USING_LOCAL_BACKEND } from '@/clara/api/config';
import { CardSetup, listPaymentMethods, SavedCard, savePaymentMethod, setDefaultPaymentMethod, startCardSetup } from '@/clara/api/endpoints';
import { useUser } from '@/clara/store/UserContext';
import { Button, Field } from '../kit';
import { Layer } from '../progress/ScanOverview';
import { declineMessage, useStripeForm } from './stripeForm';
import { checkTestCard, formatCardNumber, formatExpiry } from './testCards';

type Props = { open: boolean; onClose: () => void; onSaved: (card: SavedCard, cards?: SavedCard[]) => void };

/** "Add a new card" as a dialog, on Payment methods and at checkout. Nothing is charged. */
export default function AddCardDialog(props: Props) {
  return USING_LOCAL_BACKEND ? <DemoCardDialog {...props} /> : <StripeCardDialog {...props} />;
}

/** The card is saved by Stripe's own form, like the app's Add card in Profile. */
function StripeCardDialog({ open, onClose, onSaved }: Props) {
  const { name, email } = useUser();
  const [setup, setSetup] = useState<CardSetup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setSetup(null);
    setError(null);
    setBusy(false);
    startCardSetup()
      .then(result => live && setSetup(result))
      .catch(failure => live && setError(failure instanceof Error && failure.message ? failure.message : 'The card form could not be opened. Try again.'));
    return () => {
      live = false;
    };
  }, [open]);
  const stripe = useStripeForm(open ? setup : null, { name, email });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const current = stripe.form.current;
    if (!current || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: failure, setupIntent } = await current.stripe.confirmSetup({
        elements: current.elements,
        redirect: 'if_required',
        // "always": the app and the website may offer this card again at checkout.
        confirmParams: { return_url: window.location.href, payment_method_data: { allow_redisplay: 'always' } },
      });
      if (failure) {
        setError(declineMessage(failure, 'The card could not be saved. Try again.'));
        setBusy(false);
        return;
      }
      const id = typeof setupIntent?.payment_method === 'string' ? setupIntent.payment_method : setupIntent?.payment_method?.id;
      const cards = await listPaymentMethods();
      const card = cards.find(item => item.id === id) ?? cards[0];
      if (!card) throw new Error('The card was saved, but could not be shown yet. Reload the page to see it.');
      onSaved(card, cards);
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : 'The card could not be saved. Try again.');
      setBusy(false);
    }
  };

  return (
    <Layer open={open} onClose={busy ? () => {} : onClose} label="Add a new card" className="c-alert c-addcard">
      <form className="c-alert__card c-pay c-addcard__card" onSubmit={submit} noValidate>
        <h2 className="c-alert__title" tabIndex={-1} data-autofocus>
          Add a new card
        </h2>
        <div ref={stripe.mount} className="c-pay__element" />
        {!stripe.ready && !error && !stripe.loadError ? <p className="c-small">Loading the card form…</p> : null}
        {error ?? stripe.loadError ? (
          <p className="c-field__error" role="alert">
            {error ?? stripe.loadError}
          </p>
        ) : null}
        <p className="c-small c-addcard__hint">Your card is kept by Stripe, our payment provider. Nothing is charged now.</p>
        <div className="c-alert__buttons">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !stripe.ready}>
            {busy ? 'Saving…' : 'Save card'}
          </Button>
        </div>
      </form>
    </Layer>
  );
}

/**
 * Demo backend only. Stripe's test numbers are checked as Stripe would; only the brand, last four and expiry are kept
 * (never the number, security code or name).
 */
function DemoCardDialog({ open, onClose, onSaved }: Props) {
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [makeDefault, setMakeDefault] = useState(false);
  const [error, setError] = useState<{ field: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setName('');
    setNumber('');
    setExpiry('');
    setCvc('');
    setMakeDefault(false);
    setError(null);
    setBusy(false);
  }, [open]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setError({ field: 'name', message: 'Enter the name on the card.' });
    const result = checkTestCard(number, expiry, cvc);
    if (!result.ok) return setError({ field: result.field, message: result.message });
    setBusy(true);
    setError(null);
    try {
      const card = await savePaymentMethod(result.card);
      onSaved(card, makeDefault ? await setDefaultPaymentMethod(card.id) : undefined);
    } catch (failure) {
      setError({ field: 'card', message: failure instanceof Error && failure.message ? failure.message : 'The card could not be saved. Try again.' });
      setBusy(false);
    }
  };

  return (
    <Layer open={open} onClose={onClose} label="Add a new card" className="c-alert c-addcard">
      <form className="c-alert__card c-pay c-addcard__card" onSubmit={submit} noValidate>
        <h2 className="c-alert__title" tabIndex={-1} data-autofocus>
          Add a new card
        </h2>
        <Field id="ac-name" label="Name on card" autoComplete="cc-name" placeholder="As it appears on the card" value={name} onChange={e => setName(e.target.value)} error={error?.field === 'name' ? error.message : undefined} />
        <Field id="ac-number" label="Card number" inputMode="numeric" autoComplete="cc-number" placeholder="1234 1234 1234 1234" value={number} onChange={e => setNumber(formatCardNumber(e.target.value))} error={error?.field === 'number' ? error.message : undefined} />
        <div className="c-pay__row">
          <Field id="ac-expiry" label="Expiry" inputMode="numeric" autoComplete="cc-exp" placeholder="MM / YY" value={expiry} onChange={e => setExpiry(formatExpiry(e.target.value))} error={error?.field === 'expiry' ? error.message : undefined} />
          <Field id="ac-cvc" label="Security code" inputMode="numeric" autoComplete="cc-csc" placeholder="CVC" maxLength={4} value={cvc} onChange={e => setCvc(e.target.value.replace(/\D/g, ''))} error={error?.field === 'cvc' ? error.message : undefined} />
        </div>
        <label className="c-pay__keep">
          <input type="checkbox" checked={makeDefault} onChange={e => setMakeDefault(e.target.checked)} />
          Set as default card
        </label>
        {error?.field === 'card' ? (
          <p className="c-field__error" role="alert">
            {error.message}
          </p>
        ) : null}
        <p className="c-small c-addcard__hint">Preview only: use a Stripe test card, such as 4242 4242 4242 4242.</p>
        <div className="c-alert__buttons">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save card'}
          </Button>
        </div>
      </form>
    </Layer>
  );
}

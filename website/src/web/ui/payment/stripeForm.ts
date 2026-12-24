import type { Stripe, StripeElements, StripeError } from '@stripe/stripe-js';
import { useEffect, useRef, useState } from 'react';
import { cardName } from '@/clara/data/cards';

/** Stripe's own card form (the Payment Element). Card details go from the browser to Stripe, never to Clara. */

export type StripeSecret = { publishable_key: string; client_secret: string };
type Billing = { name?: string; email?: string; phone?: string };

const APPEARANCE = { variables: { colorPrimary: '#9c6470', borderRadius: '10px', fontFamily: 'Inter, system-ui, sans-serif' } };
const LOAD_FAILED = 'The card form could not be loaded. Check your connection and try again.';

/** The Stripe script is fetched only when a payment starts, not on every page. */
export async function stripeFor(publishableKey: string): Promise<Stripe> {
  const { loadStripe } = await import('@stripe/stripe-js/pure');
  const stripe = await loadStripe(publishableKey);
  if (!stripe) throw new Error(LOAD_FAILED);
  return stripe;
}

/** Puts Stripe's form in `mount` while there is a `secret`, and removes it afterwards. */
export function useStripeForm(secret: StripeSecret | null, billing?: Billing) {
  const mount = useRef<HTMLDivElement>(null);
  const form = useRef<{ stripe: Stripe; elements: StripeElements } | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Read once when the form opens: the page drawing again must not empty a half-typed card.
  const details = useRef(billing);
  details.current = billing;
  const key = secret?.publishable_key;
  const clientSecret = secret?.client_secret;
  useEffect(() => {
    if (!key || !clientSecret) return undefined;
    let live = true;
    let remove: (() => void) | undefined;
    setReady(false);
    setLoadError(null);
    stripeFor(key)
      .then(stripe => {
        if (!live || !mount.current) return;
        const elements = stripe.elements({ clientSecret, appearance: APPEARANCE });
        const { name, email, phone } = details.current ?? {};
        // Never Stripe Link, as in the app: it signs people in to an account of Stripe's own.
        const element = elements.create('payment', { wallets: { link: 'never' }, defaultValues: { billingDetails: { name: name || undefined, email: email || undefined, phone: phone || undefined } } });
        element.on('ready', () => live && setReady(true));
        element.on('loaderror', () => live && setLoadError(LOAD_FAILED));
        element.mount(mount.current);
        remove = () => element.destroy();
        form.current = { stripe, elements };
      })
      .catch(() => live && setLoadError(LOAD_FAILED));
    return () => {
      live = false;
      form.current = null;
      remove?.();
    };
  }, [key, clientSecret]);
  return { mount, form, ready, loadError };
}

/** Stripe's reasons for "a test card number was used with live payments". */
export const isTestCard = (error: StripeError) => ['testmode_decline', 'live_mode_test_card'].includes(error.decline_code ?? '') || /known test card/i.test(error.message ?? '');

/** What to tell the person when Stripe turns a card down, naming the card when Stripe says which it was. */
export function declineMessage(error: StripeError, fallback: string): string {
  if (isTestCard(error)) {
    const card = error.payment_method?.card;
    const used = card?.last4 && card.brand ? `You used ${cardName({ brand: card.brand, last4: card.last4 })}, which is a test card. ` : '';
    return `${used}Test cards are not accepted in the live environment. Nothing was charged. Please use a real card.`;
  }
  return error.message ?? fallback;
}

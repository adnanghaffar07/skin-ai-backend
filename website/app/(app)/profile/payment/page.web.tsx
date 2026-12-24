'use client';
import { useCallback, useEffect, useState } from 'react';
import { USING_LOCAL_BACKEND } from '@/clara/api/config';
import { deletePaymentMethod, listPaymentMethods, SavedCard, setDefaultPaymentMethod } from '@/clara/api/endpoints';
import { images } from '@/clara/assets/images';
import { showAlert } from '@/clara/components/common/AppAlert';
import { routes } from '@/web/routes';
import { cardExpiry, cardName, isExpired } from '@/clara/data/cards';
import AppShell from '@/web/ui/AppShell';
import { EmptyState, Icon, ICONS, Img, PageHead } from '@/web/ui/kit';
import AddCardDialog from '@/web/ui/payment/AddCardDialog';

const logo = (brand: string) => (brand === 'visa' ? images.profileIcons.visa : brand === 'mastercard' ? images.profileIcons.mastercard : images.profileIcons.payment);

/**
 * The app's PaymentMethodsScreen: cards saved with Stripe at checkout. Clara never sees the card number: the list comes
 * from Stripe through the server, with only the brand, last four digits and expiry.
 */
export default function PaymentMethodsPage() {
  return (
    <AppShell>
      <PaymentMethods />
    </AppShell>
  );
}

function PaymentMethods() {
  const [cards, setCards] = useState<SavedCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const makeDefault = async (card: SavedCard) => {
    try {
      setCards(await setDefaultPaymentMethod(card.id));
    } catch (error) {
      showAlert('The default card was not changed', error instanceof Error && error.message ? error.message : 'Check your connection and try again.');
    }
  };

  const load = useCallback(() => {
    setFailed(false);
    listPaymentMethods()
      .then(setCards)
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const remove = (card: SavedCard) =>
    showAlert(`Remove ${cardName(card)}?`, 'You can save a card again the next time you pay.', [
      { text: 'Keep card', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setRemoving(card.id);
          try {
            await deletePaymentMethod(card.id);
            setCards(list => (list ?? []).filter(item => item.id !== card.id));
          } catch (error) {
            showAlert('The card could not be removed', error instanceof Error && error.message ? error.message : 'Check your connection and try again.');
          } finally {
            setRemoving(null);
          }
        },
      },
    ]);

  return (
    <div className="c-page c-paym">
      <PageHead eyebrow="Profile" title="Payment methods" back fallback={routes.profile} />
      <p className="c-body c-paym__intro">Cards you save here are offered first when you pay for an order.</p>
      {cards === null && !failed ? <p className="c-accp-note">Loading your cards…</p> : null}
      {failed ? (
        <p className="c-accp-note">
          {'Your cards could not be loaded. '}
          <button type="button" className="c-link" onClick={load}>
            Try again
          </button>
        </p>
      ) : null}
      <AddCardDialog
        open={adding}
        onClose={() => setAdding(false)}
        onSaved={(card, all) => {
          setCards(list => all ?? [...(list ?? []).filter(item => item.id !== card.id), card]);
          setAdding(false);
        }}
      />
      {cards?.length === 0 ? (
        <EmptyState
          icon={ICONS.lock}
          title="No saved cards"
          body="Save a card now, and next time you can pay with one tap."
          action="Add a card"
          onAction={() => setAdding(true)}
        />
      ) : null}
      {cards?.length ? (
        <ul className="c-paym__grid">
          {cards.map((card, index) => (
            <li key={card.id} className={`c-paycard c-paycard--${card.brand}`}>
              <div className="c-paycard__top">
                <span className="c-paycard__logo">
                  <Img source={logo(card.brand)} alt="" />
                </span>
                {!USING_LOCAL_BACKEND ? null : index === 0 ? (
                  <span className="c-paycard__default">Default</span>
                ) : (
                  <button type="button" className="c-paycard__remove c-paycard__setdefault" onClick={() => makeDefault(card)}>
                    Set as default
                  </button>
                )}
              </div>
              <p className="c-paycard__number" aria-label={`${cardName(card)}`}>
                <span aria-hidden="true">•••• •••• ••••</span> {card.last4}
              </p>
              <div className="c-paycard__foot">
                <span>
                  <span className="c-paycard__label">{isExpired(card) ? 'Expired' : 'Expires'}</span>
                  {cardExpiry(card)}
                </span>
                <button type="button" className="c-paycard__remove" aria-label={`Remove ${cardName(card)}`} disabled={removing === card.id} onClick={() => remove(card)}>
                  {removing === card.id ? 'Removing…' : 'Remove'}
                </button>
              </div>
            </li>
          ))}
          <li className="c-paym__addslot">
              <button type="button" className="c-paycard-add" onClick={() => setAdding(true)}>
                <span className="c-paycard-add__icon" aria-hidden="true">
                  <Icon paths={ICONS.plus} size={22} />
                </span>
                <span className="c-paycard-add__label">Add a new card</span>
                <span className="c-paycard-add__hint">Visa, Mastercard, Amex and more</span>
              </button>
          </li>
        </ul>
      ) : null}
      <p className="c-accp-meta c-accp-fine">Cards are stored securely by Stripe. Clara never sees or keeps your full card number.</p>
    </div>
  );
}


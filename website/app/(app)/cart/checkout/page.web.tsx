'use client';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { track } from '@/clara/analytics/track';
import { internationalPhone, regionRule } from '@/clara/data/addressRules';
import { deliveryFee, deliveryPrice, deliveryPromo, optionsFor, priceRule, ShippingOptionId } from '@/clara/data/checkout';
import { countryByName } from '@/clara/data/countries';
import { deliveryAddress } from '@/clara/data/deliveryAddress';
import { toMoney, useCart } from '@/clara/store/CartContext';
import { readCheckoutDraft, saveCheckoutDraft } from '@/clara/store/checkoutDraft';
import { useOrders } from '@/clara/store/OrdersContext';
import { useUser } from '@/clara/store/UserContext';
import { isValidEmail } from '@/clara/utils/validation';
import { listAddresses, listPaymentMethods, saveAddress, SavedAddress, SavedCard, setDefaultAddress } from '@/clara/api/endpoints';
import { getSession } from '@/clara/api/session';
import { SAVED_ADDRESSES_ENABLED, USING_LOCAL_BACKEND } from '@/clara/api/config';
import { showAlert } from '@/clara/components/common/AppAlert';
import AddressFields, { ADDRESS_FIELDS, AddressLabelFields, focusFirst, labelError, useAddressForm } from '@/web/ui/address/AddressFields';
import { addressIcon, AddressKind, addressLabel, addressWithCountry, inputOf, nextKind, valuesOf } from '@/web/ui/address/addresses';
import AddCardDialog from '@/web/ui/payment/AddCardDialog';
import Dropdown from '@/web/ui/Dropdown';
import { images } from '@/clara/assets/images';
import { Icon, ICONS, Img } from '@/web/ui/kit';
import { cardExpiry, cardName, defaultCard, isExpired } from '@/clara/data/cards';
import { saveCheckoutDetails } from '@/web/checkoutDetails';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { Button, EmptyState, Field, PageHead } from '@/web/ui/kit';

const cardLogo = (brand: string) => (brand === 'visa' ? images.profileIcons.visa : brand === 'mastercard' ? images.profileIcons.mastercard : images.profileIcons.payment);

/** The app's CheckoutScreen: who the order is for, where it goes, and how fast. */
export default function CheckoutPage() {
  return (
    <AppShell>
      <Checkout />
    </AppShell>
  );
}

function Checkout() {
  useEffect(() => track('checkout_started'), []);
  // Saved cards, so the person can choose one now (or a new card) and the payment sheet starts on it.
  const [cards, setCards] = useState<SavedCard[]>([]);
  const [cardId, setCardId] = useState('new');
  const [addingCard, setAddingCard] = useState(false);
  useEffect(() => {
    if (!getSession()) return;
    listPaymentMethods()
      .then(list => {
        // An expired card cannot pay, so it is not offered here; Payment methods still lists it.
        setCards(list.filter(card => !isExpired(card)));
        const first = defaultCard(list);
        if (first) setCardId(first.id);
      })
      .catch(() => setCards([]));
  }, []);
  const router = useRouter();
  const { name: userName, email: userEmail, user } = useUser();
  const [draft] = useState(() => readCheckoutDraft(userEmail));
  // Saved addresses: null until they arrive. With none, the address is typed in the form below.
  const [addresses, setAddresses] = useState<SavedAddress[] | null>(null);
  const [addressId, setAddressId] = useState(draft?.addressId ?? '');
  const [once, setOnce] = useState<SavedAddress | null>(draft?.once ?? null);
  // The form for another address is open under the dropdown.
  const [adding, setAdding] = useState(false);
  const addressBox = useRef<HTMLDivElement>(null);
  const canSave = SAVED_ADDRESSES_ENABLED && !!getSession();
  useEffect(() => {
    (canSave ? listAddresses() : Promise.resolve([])).then(setAddresses).catch(() => setAddresses([]));
  }, [canSave]);
  const choices = [...(addresses ?? []), ...(once ? [once] : [])];
  const chosen = adding ? undefined : (choices.find(item => item.id === addressId) ?? choices[0]);
  const form = useAddressForm(() => {
    if (draft) return draft;
    const home = countryByName(user?.country)?.code ?? 'US';
    const list = regionRule(home).options;
    const saved = user?.state ?? '';
    return { name: userName, phone: '', phoneCountry: home, phoneCountryChosen: false, country: home, street: user?.address ?? '', unit: '', city: '', region: !list || list.includes(saved) ? saved : '', postal: '' };
  });
  const typed = form.values;
  const country = chosen?.country ?? typed.country;
  const [keep, setKeep] = useState(true);
  const [kind, setKind] = useState<AddressKind>('home');
  const [label, setLabel] = useState('');
  const [makeDefault, setMakeDefault] = useState(false);
  const [labelMessage, setLabelMessage] = useState<string>();
  const [email, setEmail] = useState(draft?.email ?? userEmail);
  const [emailError, setEmailError] = useState<string>();
  const [saving, setSaving] = useState(false);
  // A choice the country does not offer gives way to that country's first option.
  const [picked, setPicked] = useState(draft?.shipping ?? '');
  const options = optionsFor(country);
  const shipping: ShippingOptionId = (options.find(option => option.id === picked) ?? options[0]).id;
  const [note, setNote] = useState(draft?.note ?? '');
  useEffect(() => {
    saveCheckoutDraft({ name: typed.name, phone: typed.phone, phoneCountry: typed.phoneCountry, phoneCountryChosen: typed.phoneCountryChosen, country: typed.country, street: typed.street, unit: typed.unit, city: typed.city, region: typed.region, postal: typed.postal, email, shipping, note, addressId, once, owner: userEmail });
  }, [typed.name, typed.phone, typed.phoneCountry, typed.phoneCountryChosen, typed.country, typed.street, typed.unit, typed.city, typed.region, typed.postal, email, shipping, note, addressId, once, userEmail]);
  const { checkout } = useOrders();
  const { subtotal, lines } = useCart();
  const priceFor = (id: ShippingOptionId) => deliveryPrice(id, checkout?.shipping_options);
  const promo = deliveryPromo(priceFor(shipping), subtotal);
  const priceOf = (id: ShippingOptionId) => {
    const price = priceFor(id);
    const fee = deliveryFee(price, subtotal);
    return fee === 0 ? (price.fee > 0 ? `Free for this order (was ${toMoney(price.fee)})` : 'Free') : toMoney(fee);
  };
  const etaOf = (id: ShippingOptionId, eta: string) => {
    const rule = priceRule(priceFor(id));
    return rule ? `${eta} · ${rule}` : eta;
  };

  const focusDropdown = () => addressBox.current?.querySelector('button')?.focus();
  const startAdding = () => {
    const home = countryByName(user?.country)?.code ?? 'US';
    form.edit({ name: userName, phone: '', phoneCountry: home, phoneCountryChosen: false, country: home, street: '', unit: '', city: '', region: '', postal: '' });
    setKeep(true);
    setKind(nextKind(addresses ?? []));
    setLabel('');
    setLabelMessage(undefined);
    setMakeDefault(false);
    setAdding(true);
  };
  useEffect(() => {
    if (adding) document.getElementById('co-name')?.focus();
  }, [adding]);

  /** Shows what is missing in the typed address (and the email, when it is needed too). True when all is well. */
  const checkTyped = (withEmail: boolean) => {
    const errors = { ...form.check(), email: withEmail && !isValidEmail(email) ? 'Please enter a valid email address.' : undefined, label: canSave && keep ? labelError(kind, label) : undefined };
    setEmailError(errors.email);
    setLabelMessage(errors.label);
    return !focusFirst('co', adding ? [...ADDRESS_FIELDS, 'label', 'email'] : ['name', 'email', ...ADDRESS_FIELDS, 'label'], errors);
  };
  /** Saves the typed address if asked to, and chooses it for this order. */
  const applyTyped = async () => {
    const input = inputOf(typed, kind, label);
    const oneOff: SavedAddress = { ...input, kind: 'other', label: 'This order only', id: 'once' };
    if (canSave && keep) {
      setSaving(true);
      try {
        const saved = await saveAddress(input);
        let all = [...(addresses ?? []).filter(item => item.id !== saved.id), saved];
        // The address is saved by now, so a default that fails must not read as "not saved".
        if (adding && makeDefault) all = await setDefaultAddress(saved.id).catch(() => (showAlert('The default address was not changed', 'Your address was saved. You can make it the default from your profile.'), all));
        setAddresses(all);
        setAddressId(saved.id);
        setAdding(false);
        return;
      } catch {
        // The order does not depend on it: say so and carry on.
        showAlert('Your address was not saved', 'This order still goes to the address you entered. You can save it later from your profile.');
      } finally {
        setSaving(false);
      }
    }
    // With nothing saved the form itself stays on the page, so there is nothing to choose.
    if (adding) {
      setOnce(oneOff);
      setAddressId(oneOff.id);
      setAdding(false);
    }
  };
  const confirmAdding = async () => {
    if (saving || !checkTyped(false)) return;
    await applyTyped();
    focusDropdown();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (chosen) {
      const error = isValidEmail(email) ? undefined : 'Please enter a valid email address.';
      setEmailError(error);
      if (focusFirst('co', ['email'], { email: error })) return;
    } else {
      if (!checkTyped(true)) return;
      await applyTyped();
    }
    const to = chosen ? valuesOf(chosen) : typed;
    const card = cards.find(item => item.id === cardId);
    saveCheckoutDetails({
      shipping,
      country: to.country,
      name: to.name.trim(),
      email: email.trim(),
      phone: internationalPhone(to.phoneCountry, to.phone),
      address: deliveryAddress({ ...to, postal: to.postal.trim().toUpperCase() }),
      note: note.trim() || undefined,
      payment: 'card',
      cardId,
      cardLabel: card ? cardName(card) : cards.length ? 'New card' : undefined,
    });
    router.push(routes.reviewOrder);
  };

  if (lines.length === 0) {
    return (
      <div className="c-page c-narrow">
        <PageHead eyebrow="Cart" title="Checkout" back fallback={routes.cart} />
        <EmptyState icon={ICONS.bag} title="Your cart is empty" body="Products you add will show up here." action="Browse products" href={routes.shop} />
      </div>
    );
  }

  const emailField = (
    <Field
      id="co-email"
      label="Email address *"
      icon="mail"
      type="email"
      value={email}
      onChange={event => {
        setEmail(event.target.value);
        setEmailError(undefined);
      }}
      placeholder="you@example.com"
      autoComplete="email"
      error={emailError}
    />
  );
  const keepFields = (
    <>
      {canSave ? (
        <label className="c-pay__keep">
          <input type="checkbox" checked={keep} onChange={event => setKeep(event.target.checked)} />
          Save this address for next time
        </label>
      ) : null}
      {canSave && keep ? (
        <AddressLabelFields
          prefix="co"
          kind={kind}
          label={label}
          error={labelMessage}
          onChange={(nextKind, nextLabel) => {
            setKind(nextKind);
            setLabel(nextLabel);
            setLabelMessage(undefined);
          }}
        />
      ) : null}
      {canSave && keep && adding ? (
        <label className="c-pay__keep">
          <input type="checkbox" checked={makeDefault} onChange={event => setMakeDefault(event.target.checked)} />
          Set as default address
        </label>
      ) : null}
    </>
  );
  const noteField = (
    <div className="c-field">
      <label className="c-field__label" htmlFor="co-note">
        Order note (optional)
      </label>
      <textarea id="co-note" className="c-textarea" rows={3} value={note} onChange={event => setNote(event.target.value)} placeholder="Add a note for your order" />
    </div>
  );

  return (
    <>
      <form className="c-page c-narrow" onSubmit={submit} noValidate>
        <PageHead eyebrow="Cart" title="Checkout" back fallback={routes.cart} />
        <div className="c-two">
          <div className="c-stack">
            <h2 className="c-h3">Delivery address</h2>
            {addresses === null ? (
              <p className="c-accp-note">Loading your addresses…</p>
            ) : choices.length ? (
              <>
                <div ref={addressBox}>
                  <Dropdown
                    label="Delivery address"
                    value={chosen?.id ?? 'adding'}
                    onChange={id => {
                      if (id === 'adding') return;
                      setAddressId(id);
                      setAdding(false);
                    }}
                    options={[
                      ...choices.map((address, index) => ({
                        value: address.id,
                        content: (
                          <>
                            <span className="c-dropdown__logo c-dropdown__logo--icon">
                              <Icon paths={addressIcon(address)} size={18} />
                            </span>
                            <span className="c-ship__text">
                              <strong>{`${addressLabel(address)} · ${address.full_name}`}</strong>
                              <span className="c-small">{addressWithCountry(address)}</span>
                            </span>
                            {index === 0 && address !== once ? <span className="c-paycard__default">Default</span> : null}
                          </>
                        ),
                      })),
                      ...(adding
                        ? [
                            {
                              value: 'adding',
                              content: (
                                <>
                                  <span className="c-dropdown__logo c-dropdown__logo--icon">
                                    <Icon paths={ICONS.plus} size={18} />
                                  </span>
                                  <span className="c-ship__text">
                                    <strong>New address</strong>
                                    <span className="c-small">Fill in the details below</span>
                                  </span>
                                </>
                              ),
                            },
                          ]
                        : []),
                    ]}
                    action={adding ? undefined : {
                      content: (
                        <>
                          <Icon paths={ICONS.plus} size={18} /> Add a new address
                        </>
                      ),
                      onSelect: startAdding,
                    }}
                  />
                </div>
                {adding ? (
                  <div className="c-addr-new">
                    <div
                      className="c-card c-addr-new__form"
                      role="group"
                      aria-label="New address"
                      onKeyDown={event => {
                        // Enter uses this address; it must not send the whole checkout.
                        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
                          event.preventDefault();
                          void confirmAdding();
                        }
                      }}
                    >
                      <AddressFields form={form} prefix="co" />
                      {keepFields}
                      <div className="c-card__actions">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={saving}
                          onClick={() => {
                            setAdding(false);
                            focusDropdown();
                          }}
                        >
                          Cancel
                        </Button>
                        <Button type="button" disabled={saving} onClick={confirmAdding}>
                          {saving ? 'Saving…' : 'Use this address'}
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}
                {emailField}
                {noteField}
              </>
            ) : (
              <>
                <AddressFields form={form} prefix="co" afterName={emailField} />
                {keepFields}
              </>
            )}
          </div>
          <div className="c-stack c-sticky">
            <h2 className="c-h3">Delivery options</h2>
            <Dropdown
              label="Delivery options"
              value={shipping}
              onChange={setPicked}
              options={options.map(option => ({
                value: option.id,
                content: (
                  <>
                    <span className="c-ship__text">
                      <strong>{option.title}</strong>
                      <span className="c-small">{etaOf(option.id, option.eta)}</span>
                    </span>
                    <span className="c-ship__price">{priceOf(option.id)}</span>
                  </>
                ),
              }))}
            />
            {promo ? (
              <div className="c-freeship">
                <span className="c-freeship__icon">
                  <Icon paths={promo.saving ? ICONS.check : ICONS.truck} size={20} />
                </span>
                <div className="c-freeship__text">
                  <strong>{promo.title}</strong>
                  <span>{promo.detail}</span>
                  {promo.saving ? null : (
                    <span className="c-freeship__bar" aria-hidden="true">
                      <span style={{ width: `${promo.progress * 100}%` }} />
                    </span>
                  )}
                </div>
                {promo.saving ? null : (
                  <Button variant="outline" size="sm" href={routes.shop} className="c-freeship__more">
                    Add more
                  </Button>
                )}
              </div>
            ) : null}
            {cards.length ? (
              <>
                <h2 className="c-h3">Payment method</h2>
                <Dropdown
                  label="Payment method"
                  value={cardId}
                  onChange={setCardId}
                  options={[
                    ...cards.map((card, index) => ({
                      value: card.id,
                      content: (
                        <>
                          <span className="c-dropdown__logo">
                            <Img source={cardLogo(card.brand)} alt="" />
                          </span>
                          <span className="c-ship__text">
                            <strong>{cardName(card)}</strong>
                            <span className="c-small">{`Expires ${cardExpiry(card)}`}</span>
                          </span>
                          {index === 0 && USING_LOCAL_BACKEND ? <span className="c-paycard__default">Default</span> : null}
                        </>
                      ),
                    })),
                    // A live backend takes a new card in the payment sheet, so "new" is a choice there.
                    ...(USING_LOCAL_BACKEND ? [] : [{ value: 'new', content: <span className="c-ship__text"><strong>A new card</strong><span className="c-small">Enter it when you pay</span></span> }]),
                  ]}
                  action={{
                    content: (
                      <>
                        <Icon paths={ICONS.plus} size={18} /> {USING_LOCAL_BACKEND ? 'Add a new card' : 'Save a new card'}
                      </>
                    ),
                    onSelect: () => setAddingCard(true),
                  }}
                />
              </>
            ) : null}
            {choices.length ? null : noteField}
            <Button type="submit" block disabled={addresses === null || saving}>
              Continue to Payment
            </Button>
          </div>
        </div>
      </form>
      {/* Outside the form: a submit inside a dialog would also submit the checkout. */}
      <AddCardDialog
        open={addingCard}
        onClose={() => setAddingCard(false)}
        onSaved={(card, all) => {
          setCards(list => all ?? [...list.filter(item => item.id !== card.id), card]);
          setCardId(card.id);
          setAddingCard(false);
        }}
      />
    </>
  );
}

'use client';
import { useSearchParams } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { listAddresses, SavedAddress, saveAddress, setDefaultAddress } from '@/clara/api/endpoints';
import { showAlert } from '@/clara/components/common/AppAlert';
import { countryByName } from '@/clara/data/countries';
import { useUser } from '@/clara/store/UserContext';
import { routes } from '@/web/routes';
import AddressFields, { ADDRESS_FIELDS, AddressLabelFields, focusFirst, labelError, useAddressForm } from '@/web/ui/address/AddressFields';
import { inputOf, nextKind, valuesOf } from '@/web/ui/address/addresses';
import AppShell from '@/web/ui/AppShell';
import { Button, EmptyState, ICONS, PageHead } from '@/web/ui/kit';
import { useUnsavedChanges } from '@/web/ui/profile-more/parts';

/** Add a delivery address, or change the one named by ?id=. */
export default function AddressPage() {
  return (
    <AppShell>
      <Address />
    </AppShell>
  );
}

function Address() {
  const id = useSearchParams().get('id');
  const [addresses, setAddresses] = useState<SavedAddress[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    listAddresses()
      .then(setAddresses)
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const address = addresses?.find(item => item.id === id);
  const title = id ? 'Edit address' : 'Add a new address';
  if (addresses && (address || !id)) return <AddressForm key={id} title={title} address={address} addresses={addresses} />;
  return (
    <div className="c-page c-narrow">
      <PageHead eyebrow="Saved addresses" title={title} back fallback={routes.addresses} />
      {addresses ? (
        <EmptyState icon={ICONS.pin} title="This address is not saved any more" body="It may have been removed on another device." action="Saved addresses" href={routes.addresses} />
      ) : failed ? (
        <p className="c-accp-note">
          {'Your addresses could not be loaded. '}
          <button type="button" className="c-link" onClick={load}>
            Try again
          </button>
        </p>
      ) : (
        <p className="c-accp-note">Loading…</p>
      )}
    </div>
  );
}

function AddressForm({ title, address, addresses }: { title: string; address?: SavedAddress; addresses: SavedAddress[] }) {
  const { name, user } = useUser();
  const form = useAddressForm(() => {
    if (address) return valuesOf(address);
    const country = countryByName(user?.country)?.code ?? 'US';
    return { name, phone: '', phoneCountry: country, phoneCountryChosen: false, country, street: '', unit: '', city: '', region: '', postal: '' };
  });
  const [kind, setKind] = useState(address?.kind ?? nextKind(addresses));
  const [label, setLabel] = useState(address?.label ?? '');
  const [labelMessage, setLabelMessage] = useState<string>();
  const [makeDefault, setMakeDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  // The first address is the default one, so there is nothing to choose for it.
  const canBeDefault = addresses.length > 0 && addresses[0].id !== address?.id;

  const save = async () => {
    if (busy) return;
    const errors = { ...form.check(), label: labelError(kind, label) };
    setLabelMessage(errors.label);
    if (focusFirst('ad', [...ADDRESS_FIELDS, 'label'], errors)) return;
    setBusy(true);
    setFailure('');
    try {
      const saved = await saveAddress(inputOf(form.values, kind, label), address?.id);
      // The address is saved by now, so a default that fails must not read as "not saved".
      if (canBeDefault && makeDefault) await setDefaultAddress(saved.id).catch(() => showAlert('The default address was not changed', 'Your address was saved. You can make it the default from Saved addresses.'));
      leave();
    } catch (error) {
      setFailure(error instanceof Error && error.message ? error.message : 'The address could not be saved. Try again.');
      setBusy(false);
    }
  };
  const now = JSON.stringify([form.values, kind, label, makeDefault]);
  const [before] = useState(now);
  const { leave, back } = useUnsavedChanges(now !== before, save);

  return (
    <form
      className="c-page c-narrow"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void save();
      }}
      noValidate
    >
      <PageHead eyebrow="Saved addresses" title={title} back onBack={back} />
      <div className="c-two c-addrpage">
        <section className="c-card c-addrpage__fields" aria-label="Address details">
          <AddressFields form={form} prefix="ad" />
        </section>
        <section className="c-card c-sticky c-addrpage__save" aria-label="Save address">
          <AddressLabelFields
            prefix="ad"
            kind={kind}
            label={label}
            error={labelMessage}
            onChange={(nextKind, nextLabel) => {
              setKind(nextKind);
              setLabel(nextLabel);
              setLabelMessage(undefined);
            }}
          />
          {canBeDefault ? (
            <label className="c-pay__keep">
              <input type="checkbox" checked={makeDefault} onChange={event => setMakeDefault(event.target.checked)} />
              Set as default address
            </label>
          ) : null}
          {failure ? (
            <p className="c-field__error" role="alert">
              {failure}
            </p>
          ) : null}
          <div className="c-addrpage__buttons">
            <Button type="submit" block disabled={busy}>
              {busy ? 'Saving…' : 'Save address'}
            </Button>
            <Button type="button" variant="outline" block disabled={busy} onClick={back}>
              Cancel
            </Button>
          </div>
        </section>
      </div>
    </form>
  );
}

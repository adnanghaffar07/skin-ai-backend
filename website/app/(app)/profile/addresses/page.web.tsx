'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { deleteAddress, listAddresses, SavedAddress, setDefaultAddress } from '@/clara/api/endpoints';
import { showAlert } from '@/clara/components/common/AppAlert';
import { routes } from '@/web/routes';
import { addressIcon, addressLabel, addressPhone, addressWithCountry } from '@/web/ui/address/addresses';
import AppShell from '@/web/ui/AppShell';
import { Button, EmptyState, Icon, ICONS, PageHead } from '@/web/ui/kit';

/** Delivery addresses kept with the account, offered at checkout. The first one is the default. */
export default function SavedAddressesPage() {
  return (
    <AppShell>
      <SavedAddresses />
    </AppShell>
  );
}

const reason = (error: unknown) => (error instanceof Error && error.message ? error.message : 'Check your connection and try again.');

function SavedAddresses() {
  const [addresses, setAddresses] = useState<SavedAddress[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(() => {
    setFailed(false);
    listAddresses()
      .then(setAddresses)
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const makeDefault = async (address: SavedAddress) => {
    try {
      setAddresses(await setDefaultAddress(address.id));
    } catch (error) {
      showAlert('The default address was not changed', reason(error));
    }
  };
  const remove = (address: SavedAddress) =>
    showAlert(`Remove ${addressLabel(address)}?`, 'Orders you have already placed keep their address.', [
      { text: 'Keep address', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setRemoving(address.id);
          try {
            await deleteAddress(address.id);
            setAddresses(list => (list ?? []).filter(item => item.id !== address.id));
          } catch (error) {
            showAlert('The address could not be removed', reason(error));
          } finally {
            setRemoving(null);
          }
        },
      },
    ]);

  return (
    <div className="c-page c-paym">
      <PageHead eyebrow="Profile" title="Saved addresses" back fallback={routes.profile} />
      <p className="c-body c-paym__intro">Addresses you save here can be chosen at checkout, so you don&apos;t have to type them again.</p>
      {addresses === null && !failed ? <p className="c-accp-note">Loading your addresses…</p> : null}
      {failed ? (
        <p className="c-accp-note">
          {'Your addresses could not be loaded. '}
          <button type="button" className="c-link" onClick={load}>
            Try again
          </button>
        </p>
      ) : null}
      {addresses?.length === 0 ? <EmptyState icon={ICONS.pin} title="No saved addresses" body="Save your home, office or any other address. Next time you order, just choose it at checkout." action="Add an address" href={routes.addAddress} /> : null}
      {addresses?.length ? (
        <ul className="c-paym__grid c-addr-grid">
          {addresses.map((address, index) => (
            <li key={address.id} className="c-card c-addrcard">
              <div className="c-addrcard__top">
                <span className="c-badge c-badge--icon c-badge--brand">
                  <Icon paths={addressIcon(address)} size={16} stroke={1.8} />
                  <span>{addressLabel(address)}</span>
                </span>
                {index === 0 ? (
                  <span className="c-badge c-badge--icon c-badge--muted">Default</span>
                ) : (
                  <button type="button" className="c-link" aria-label={`Set ${addressLabel(address)} as default`} onClick={() => makeDefault(address)}>
                    Set as default
                  </button>
                )}
              </div>
              <div className="c-addrcard__text">
                <strong>{address.full_name}</strong>
                <span>{addressWithCountry(address)}</span>
                <span>{addressPhone(address)}</span>
              </div>
              <div className="c-addrcard__foot">
                <Button variant="outline" size="sm" title="Edit" aria-label={`Edit ${addressLabel(address)}`} href={routes.editAddress(address.id)}>
                  <Icon paths={ICONS.edit} size={18} />
                </Button>
                <Button variant="danger-outline" size="sm" title="Remove" aria-label={`Remove ${addressLabel(address)}`} disabled={removing === address.id} onClick={() => remove(address)}>
                  <Icon paths={ICONS.trash} size={18} />
                </Button>
              </div>
            </li>
          ))}
          <li className="c-paym__addslot">
            <Link className="c-paycard-add" href={routes.addAddress}>
              <span className="c-paycard-add__icon" aria-hidden="true">
                <Icon paths={ICONS.plus} size={22} />
              </span>
              <span className="c-paycard-add__label">Add a new address</span>
              <span className="c-paycard-add__hint">Home, office or anywhere else</span>
            </Link>
          </li>
        </ul>
      ) : null}
    </div>
  );
}

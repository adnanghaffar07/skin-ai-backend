import type { SavedAddress, SavedAddressInput } from '@/clara/api/endpoints';
import { internationalPhone } from '@/clara/data/addressRules';
import { countryByCode } from '@/clara/data/countries';
import { deliveryAddress } from '@/clara/data/deliveryAddress';
import { ICONS } from '../kit';

/** What the address form holds while it is filled in. */
export type AddressValues = {
  name: string;
  phone: string;
  phoneCountry: string;
  /** False while the dialling code simply follows the country. */
  phoneCountryChosen: boolean;
  country: string;
  street: string;
  unit: string;
  city: string;
  region: string;
  postal: string;
};

export type AddressKind = SavedAddress['kind'];
export const ADDRESS_KINDS: { id: AddressKind; label: string; icon: string[] }[] = [
  { id: 'home', label: 'Home', icon: ICONS.home },
  { id: 'office', label: 'Office', icon: ICONS.briefcase },
  { id: 'other', label: 'Other', icon: ICONS.pin },
];

/** The label offered first for a new address: the first of Home and Office not used yet. */
export const nextKind = (addresses: SavedAddress[]): AddressKind => (['home', 'office'] as const).find(kind => !addresses.some(item => item.kind === kind)) ?? 'other';

export const addressIcon = (address: SavedAddress) => ADDRESS_KINDS.find(kind => kind.id === address.kind)?.icon ?? ICONS.pin;
export const addressLabel = (address: SavedAddress) => (address.kind === 'other' && address.label) || (ADDRESS_KINDS.find(kind => kind.id === address.kind)?.label ?? 'Other');

/** "221 Rose Lane, Springfield, Illinois 62704", as the order stores it (the country travels separately). */
export const addressLine = (address: SavedAddress) => deliveryAddress({ street: address.street, unit: address.unit, city: address.city, region: address.region, postal: address.postal_code });
export const addressWithCountry = (address: SavedAddress) => [addressLine(address), countryByCode(address.country)?.name].filter(Boolean).join(', ');
export const addressPhone = (address: SavedAddress) => internationalPhone(address.phone_country, address.phone);

export const valuesOf = (address: SavedAddress): AddressValues => ({
  name: address.full_name,
  phone: address.phone,
  phoneCountry: address.phone_country,
  phoneCountryChosen: address.phone_country !== address.country,
  country: address.country,
  street: address.street,
  unit: address.unit,
  city: address.city,
  region: address.region,
  postal: address.postal_code,
});

export const inputOf = (values: AddressValues, kind: AddressKind, label: string): SavedAddressInput => ({
  kind,
  label: kind === 'other' ? label.trim() : null,
  full_name: values.name.trim(),
  phone: values.phone.trim(),
  phone_country: values.phoneCountry,
  street: values.street.trim(),
  unit: values.unit.trim(),
  city: values.city.trim(),
  region: values.region.trim(),
  postal_code: values.postal.trim().toUpperCase(),
  country: values.country,
});

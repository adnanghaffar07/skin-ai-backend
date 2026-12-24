'use client';
import { ADDRESS_LABELS_ENABLED } from '@/clara/api/config';
import { ReactNode, useState } from 'react';
import { examplePhone, hasPostalCodes, phoneCountries, phoneError, postalError, postalName, postalRule, regionError, regionRule } from '@/clara/data/addressRules';
import { countries } from '@/clara/data/countries';
import { Field, Icon } from '../kit';
import { ADDRESS_KINDS, AddressKind, AddressValues } from './addresses';

type FieldKey = 'name' | 'phone' | 'street' | 'city' | 'region' | 'postal';
export type AddressErrors = Partial<Record<FieldKey, string>>;
export const ADDRESS_FIELDS: FieldKey[] = ['name', 'phone', 'street', 'city', 'region', 'postal'];

export function Select({ label, value, options, onChange, error, placeholder, id }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; error?: string; placeholder?: string; id: string }) {
  return (
    <div className="c-field">
      <label className="c-field__label" htmlFor={id}>
        {label}
      </label>
      <div className={`c-field__box${error ? ' is-error' : ''}`}>
        <select id={id} value={value} onChange={event => onChange(event.target.value)} aria-invalid={!!error}>
          {placeholder ? <option value="">{placeholder}</option> : null}
          {options.map(option => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {error ? <p className="c-field__error">{error}</p> : null}
    </div>
  );
}

/** The state and checks of one address form, shared by checkout and the saved address dialog. */
export function useAddressForm(initial: AddressValues | (() => AddressValues)) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<AddressErrors>({});
  /** Changes fields and clears their messages. */
  const edit = (patch: Partial<AddressValues>) => {
    setValues(current => ({ ...current, ...patch }));
    setErrors(current => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in patch))));
  };
  const chooseCountry = (picked: string) => {
    const next = regionRule(picked).options;
    const keeps = next ? next.includes(values.region) : !regionRule(values.country).options;
    // Region, postal code and phone are named too, so a message about the old country goes away.
    edit({ country: picked, region: keeps ? values.region : '', postal: values.postal, ...(values.phoneCountryChosen ? {} : { phoneCountry: picked, phone: values.phone }) });
  };
  /** Shows what is missing and returns it. */
  const check = (): AddressErrors => {
    const { name, phone, phoneCountry, street, city, country, region, postal } = values;
    const found: AddressErrors = {
      name: name.trim().length >= 2 ? undefined : 'Please enter your full name.',
      phone: phoneError(phoneCountry, phone) ?? undefined,
      street: street.trim().length < 3 ? 'Please enter your street address.' : undefined,
      city: city.trim().length >= 2 ? undefined : 'Please enter your city.',
      region: regionError(country, region) ?? undefined,
      postal: hasPostalCodes(country) ? (postalError(country, postal) ?? undefined) : undefined,
    };
    setErrors(found);
    return found;
  };
  return { values: hasPostalCodes(values.country) ? values : { ...values, postal: '' }, errors, edit, chooseCountry, check };
}

/** Name, phone and address fields, named and checked the way the chosen country writes them. `prefix` keeps ids unique. */
export default function AddressFields({ form, prefix, afterName }: { form: ReturnType<typeof useAddressForm>; prefix: string; afterName?: ReactNode }) {
  const { values, errors, edit, chooseCountry } = form;
  const region = regionRule(values.country);
  const postal = postalRule(values.country);
  return (
    <>
      <Field id={`${prefix}-name`} label="Full name *" icon="user" value={values.name} onChange={e => edit({ name: e.target.value })} placeholder="First and last name" autoComplete="name" error={errors.name} />
      {afterName}
      <div className="c-phone">
        <Select id={`${prefix}-phone-country`} label="Country code" value={values.phoneCountry} options={phoneCountries.map(item => ({ value: item.code, label: item.label }))} onChange={picked => edit({ phoneCountry: picked, phoneCountryChosen: true, phone: values.phone })} />
        <Field id={`${prefix}-phone`} label="Mobile number *" type="tel" value={values.phone} onChange={e => edit({ phone: e.target.value })} placeholder={examplePhone(values.phoneCountry)} autoComplete="tel-national" error={errors.phone} />
      </div>
      <Select id={`${prefix}-country`} label="Country *" value={values.country} options={countries.map(item => ({ value: item.code, label: item.name }))} onChange={chooseCountry} />
      <Field id={`${prefix}-street`} label="Street address *" value={values.street} onChange={e => edit({ street: e.target.value })} placeholder="House number and street" autoComplete="address-line1" error={errors.street} />
      <Field id={`${prefix}-unit`} label="Apartment, suite or building (optional)" value={values.unit} onChange={e => edit({ unit: e.target.value })} placeholder="Apartment, suite, unit or building" autoComplete="address-line2" />
      <div className="c-cityline">
        <Field id={`${prefix}-city`} label="City *" value={values.city} onChange={e => edit({ city: e.target.value })} placeholder="Enter your city" autoComplete="address-level2" error={errors.city} />
        {region.options ? (
          <Select id={`${prefix}-region`} label={`${region.label}${region.required ? ' *' : ''}`} value={values.region} placeholder={`Select ${region.label.toLowerCase()}`} options={region.options.map(item => ({ value: item, label: item }))} onChange={value => edit({ region: value })} error={errors.region} />
        ) : (
          <Field id={`${prefix}-region`} label={region.required ? `${region.label} *` : `${region.label} (optional)`} value={values.region} onChange={e => edit({ region: e.target.value })} placeholder={`Enter your ${region.label.toLowerCase()}`} autoComplete="address-level1" error={errors.region} />
        )}
        {hasPostalCodes(values.country) ? (
          <Field id={`${prefix}-postal`} label={postal.required ? `${postal.label} *` : `${postal.label} (optional)`} value={values.postal} onChange={e => edit({ postal: e.target.value })} placeholder={`Enter your ${postalName(postal.label)}`} autoComplete="postal-code" error={errors.postal} />
        ) : null}
      </div>
    </>
  );
}

/** Home, Office or a name of the person's own. */
export function AddressLabelFields({ prefix, kind, label, error, onChange }: { prefix: string; kind: AddressKind; label: string; error?: string; onChange: (kind: AddressKind, label: string) => void }) {
  if (!ADDRESS_LABELS_ENABLED) return null;
  return (
    <>
      <div className="c-field" role="group" aria-labelledby={`${prefix}-kind`}>
        <span className="c-field__label" id={`${prefix}-kind`}>
          Save as
        </span>
        <div className="c-addr-kinds">
          {ADDRESS_KINDS.map(item => (
            <button key={item.id} type="button" className="c-chip" aria-pressed={item.id === kind} onClick={() => onChange(item.id, label)}>
              <Icon paths={item.icon} size={16} />
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {kind === 'other' ? <Field id={`${prefix}-label`} label="Label name *" value={label} maxLength={30} onChange={e => onChange(kind, e.target.value)} placeholder="For example, Parents' house" error={error} /> : null}
    </>
  );
}
/** A label is needed only for "Other". */
export const labelError = (kind: AddressKind, label: string) => (ADDRESS_LABELS_ENABLED && kind === 'other' && !label.trim() ? 'Please enter a name for this address.' : undefined);

/** Moves to the first field with a message. */
export const focusFirst = (prefix: string, keys: string[], errors: Partial<Record<string, string>>) => {
  const first = keys.find(key => errors[key]);
  if (first) document.getElementById(`${prefix}-${first}`)?.focus();
  return !!first;
};

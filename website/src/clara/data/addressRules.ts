import { getCountries, getCountryCallingCode, getExampleNumber, isValidPhoneNumber, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/min';
import mobileExamples from 'libphonenumber-js/mobile/examples';
import { canadaProvinces } from './canadaProvinces';
import { countries } from './countries';
import { usStates } from './usStates';

/**
 * How an address and phone number are written and checked in each country, for Checkout. Postal code formats follow
 * each country's postal service (Google's address data); countries not listed accept any short code, or none. Phone
 * numbers are checked with libphonenumber, the library Android itself uses.
 */

type PostalRule = { label: string; example: string; pattern?: RegExp; required: boolean };

const P = (label: string, example: string, pattern: RegExp, required = true): PostalRule => ({ label, example, pattern, required });
const NONE: PostalRule = { label: 'Postal code', example: '', required: false };

const POSTAL: Record<string, PostalRule> = {
  US: P('ZIP code', '90012', /^\d{5}(-\d{4})?$/),
  CA: P('Postal code', 'M5V 2T6', /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] ?\d[ABCEGHJ-NPRSTV-Z]\d$/i),
  GB: P('Postcode', 'SW1A 1AA', /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i),
  AU: P('Postcode', '2000', /^\d{4}$/),
  NZ: P('Postcode', '1010', /^\d{4}$/),
  IN: P('PIN code', '110001', /^[1-9]\d{5}$/),
  PK: P('Postal code', '54000', /^\d{5}$/),
  BD: P('Postal code', '1212', /^\d{4}$/),
  LK: P('Postal code', '00100', /^\d{5}$/),
  SA: P('Postal code', '12345', /^\d{5}(-\d{4})?$/),
  KW: P('Postal code', '13001', /^\d{5}$/),
  OM: P('Postal code', '112', /^\d{3}$/),
  BH: P('Postal code', '317', /^\d{3,4}$/, false),
  EG: P('Postal code', '11511', /^\d{5}$/),
  TR: P('Postal code', '34000', /^\d{5}$/),
  DE: P('Postal code', '10115', /^\d{5}$/),
  FR: P('Postal code', '75001', /^\d{5}$/),
  IT: P('Postal code', '00184', /^\d{5}$/),
  ES: P('Postal code', '28013', /^\d{5}$/),
  PT: P('Postal code', '1100-148', /^\d{4}-\d{3}$/),
  NL: P('Postal code', '1012 AB', /^\d{4} ?[A-Z]{2}$/i),
  BE: P('Postal code', '1000', /^\d{4}$/),
  CH: P('Postal code', '8001', /^\d{4}$/),
  AT: P('Postal code', '1010', /^\d{4}$/),
  SE: P('Postal code', '111 22', /^\d{3} ?\d{2}$/),
  NO: P('Postal code', '0150', /^\d{4}$/),
  DK: P('Postal code', '1050', /^\d{4}$/),
  FI: P('Postal code', '00100', /^\d{5}$/),
  PL: P('Postal code', '00-001', /^\d{2}-\d{3}$/),
  IE: P('Eircode', 'D02 X285', /^[A-Z]\d[\dW] ?[A-Z\d]{4}$/i, false),
  JP: P('Postal code', '100-0001', /^\d{3}-?\d{4}$/),
  KR: P('Postal code', '03187', /^\d{5}$/),
  CN: P('Postal code', '100000', /^\d{6}$/),
  SG: P('Postal code', '018956', /^\d{6}$/),
  MY: P('Postcode', '50000', /^\d{5}$/),
  TH: P('Postal code', '10200', /^\d{5}$/),
  ID: P('Postal code', '10110', /^\d{5}$/),
  PH: P('ZIP code', '1000', /^\d{4}$/),
  VN: P('Postal code', '100000', /^\d{6}$/, false),
  BR: P('CEP', '01310-100', /^\d{5}-?\d{3}$/),
  MX: P('Postal code', '06000', /^\d{5}$/),
  AR: P('Postal code', 'C1002', /^([A-Z]\d{4}[A-Z]{3}|[A-Z]?\d{4})$/i),
  ZA: P('Postal code', '8001', /^\d{4}$/),
  NG: P('Postal code', '100001', /^\d{6}$/, false),
  KE: P('Postal code', '00100', /^\d{5}$/, false),
  // No postal codes in everyday use.
  AE: NONE,
  QA: NONE,
  HK: NONE,
};

/** Any other country: an optional code of letters, digits, spaces and dashes. */
const OTHER: PostalRule = { label: 'Postal code', example: '', pattern: /^[A-Z\d][A-Z\d -]{1,9}$/i, required: false };

export function postalRule(country: string): PostalRule {
  return POSTAL[country] ?? OTHER;
}

/** Whether the country has postal codes at all (no field is shown where it has none). */
export const hasPostalCodes = (country: string) => POSTAL[country] !== NONE;

/** Null when the postal code is fine, otherwise what to fix. */
/**
 * The postal code's name mid-sentence: "postal code" and "postcode" in lower case, while names such as "ZIP code",
 * "PIN code", "CEP" and "Eircode" keep their capitals.
 */
export const postalName = (label: string) => (/^Post(al )?code$/.test(label) ? label.toLowerCase() : label);

export function postalError(country: string, value: string): string | null {
  const rule = postalRule(country);
  const code = value.trim();
  const name = postalName(rule.label);
  if (!code) {
    return rule.required ? `Please enter your ${name}.` : null;
  }
  if (rule.pattern && !rule.pattern.test(code)) {
    // Short and generic, with no sample code (QA #24).
    return `Please enter a valid ${name}.`;
  }
  return null;
}

type RegionRule = { label: string; required: boolean; options?: string[] };

const REGIONS: Record<string, RegionRule> = {
  US: { label: 'State', required: true, options: usStates },
  CA: { label: 'Province', required: true, options: canadaProvinces },
  AU: { label: 'State or territory', required: true },
  IN: { label: 'State', required: true },
  AE: { label: 'Emirate', required: true },
  BR: { label: 'State', required: true },
  MX: { label: 'State', required: true },
  MY: { label: 'State', required: true },
  CN: { label: 'Province', required: true },
  JP: { label: 'Prefecture', required: true },
  IT: { label: 'Province', required: true },
  ES: { label: 'Province', required: true },
  AR: { label: 'Province', required: true },
  NG: { label: 'State', required: true },
  PK: { label: 'Province', required: true },
  GB: { label: 'County', required: false },
  IE: { label: 'County', required: false },
};

/** What the region is called in the country, whether it is needed, and the list to pick from (USA, Canada). */
export function regionRule(country: string): RegionRule {
  return REGIONS[country] ?? { label: 'State, province or region', required: false };
}

export function regionError(country: string, value: string): string | null {
  const rule = regionRule(country);
  const region = value.trim();
  if (!region) {
    return rule.required ? (rule.options ? `Please select your ${rule.label.toLowerCase()}.` : `Please enter your ${rule.label.toLowerCase()}.`) : null;
  }
  if (rule.options && !rule.options.includes(region)) {
    return `Please select your ${rule.label.toLowerCase()} from the list.`;
  }
  return null;
}

const supported = new Set<string>(getCountries());

/** The country's dialling code ("92" for Pakistan); the USA's for a country the phone library does not know. */
export function dialCode(country: string): string {
  return supported.has(country) ? getCountryCallingCode(country as CountryCode) : '1';
}

/** Every country that has a dialling code, for the code picker: "Pakistan (+92)". */
export const phoneCountries = countries
  .filter(country => supported.has(country.code))
  .map(country => ({ code: country.code, label: `${country.name} (+${dialCode(country.code)})` }));

/** Null when the number is a real number in that country, otherwise what to fix. */
export function phoneError(country: string, national: string): string | null {
  const digits = national.replace(/\D/g, '');
  if (!digits) {
    return 'Please enter your mobile number.';
  }
  const name = countries.find(item => item.code === country)?.name ?? 'this country';
  if (!supported.has(country) || !isValidPhoneNumber(digits, country as CountryCode)) {
    return `Please enter a valid mobile number for ${name} (+${dialCode(country)}).`;
  }
  return null;
}

/** The number written the international way for the order: "+92 300 1234567". */
export function internationalPhone(country: string, national: string): string {
  const digits = national.replace(/\D/g, '');
  const parsed = supported.has(country) ? parsePhoneNumberFromString(digits, country as CountryCode) : undefined;
  return parsed ? parsed.formatInternational() : `+${dialCode(country)} ${digits}`;
}

/** A made-up mobile number written the local way, as the field's hint ("0301 2345678" for Pakistan). */
export function examplePhone(country: string): string {
  const example = supported.has(country) ? getExampleNumber(country as CountryCode, mobileExamples) : undefined;
  return example ? example.formatNational() : 'Mobile number';
}

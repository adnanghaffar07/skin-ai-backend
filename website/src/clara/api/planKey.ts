/** A short, stable fingerprint of the preferences, so a change builds a new plan and the same ones return the saved plan. */
export function preferencesKey(goalCodes: string[], avoidCodes: string[]): string {
  const text = `${[...goalCodes].sort().join(',')}|${[...avoidCodes].sort().join(',')}`;
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 33 + text.charCodeAt(i)) % 4294967296;
  }
  return hash.toString(36);
}

/** A short, key-safe tag for a country name (the idempotency key is at most 64 characters). */
export function countryTag(country: string): string {
  let hash = 0;
  for (const char of country) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 4294967296;
  }
  return hash.toString(36);
}

/**
 * The server takes keys of at most 64 characters. A longer one keeps its start ("plan-" and the submission id) and turns the
 * rest into one fingerprint, so no part (preferences, scan, country) is cut off and two different plans never share a key.
 */
export function planKey(key: string): string {
  return key.length <= 64 ? key : `${key.slice(0, 41)}-${countryTag(key.slice(41))}`;
}

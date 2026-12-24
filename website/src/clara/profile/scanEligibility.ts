import type { SkinProfile } from './skinProfile';

/** True when a date of birth (yyyy-mm-dd) says the person has not turned 18 yet. A missing or unreadable date proves nothing. */
export function isUnder18(birthDate: string | undefined, today: Date = new Date()): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate ?? '');
  if (!match) {
    return false;
  }
  const turns18 = Date.UTC(Number(match[1]) + 18, Number(match[2]) - 1, Number(match[3]));
  return turns18 > Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
}

/**
 * The same age rule the server applies before a face scan. A date of birth is exact, so when there is one it decides;
 * the questionnaire's age band only counts without one. Otherwise someone who picked "Under 18" in the questionnaire
 * stayed blocked after entering an adult date of birth (QA).
 */
export const isScanAgeRestricted = (ageBand: SkinProfile['ageBand'], birthDate?: string, today?: Date) =>
  /^\d{4}-\d{2}-\d{2}$/.test(birthDate ?? '') ? isUnder18(birthDate, today) : ageBand === 'under-18';

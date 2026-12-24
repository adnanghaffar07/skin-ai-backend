import type { ScanResult } from '../api/endpoints';

/** What the face scan assessed, as the AI service reports it (analysis.scan_results), in everyday words. */

/** The AI service's codes, in everyday words. Unknown codes are spelled out from the code itself. */
const NAMES: Record<string, string> = {
  redness_sensitivity: 'Redness',
  redness: 'Redness',
  oiliness: 'Shine',
  oiliness_shine: 'Shine',
  shine: 'Shine',
  acne_breakouts: 'Breakouts',
  blemishes: 'Breakouts',
  dark_circles: 'Dark circles',
  dark_spots: 'Dark spots',
  uneven_tone: 'Uneven tone',
  texture: 'Texture',
  dryness_dehydration: 'Dryness',
  fine_lines: 'Fine lines',
  fineLines: 'Fine lines',
  // Read from the photo by the AI (extended scan, contract 1.1). Never called melasma: no diagnosis.
  // The same short names as the scan tiles, so one finding has one name on every screen and in the PDF (QA).
  comedones: 'Blackheads',
  enlarged_pores: 'Pores',
  pores: 'Pores',
  patchy_pigmentation: 'Pigmentation',
  pigment_patches: 'Pigmentation',
  patches: 'Pigmentation',
  uneven_texture: 'Texture',
  darkSpots: 'Dark spots',
  darkCircles: 'Dark circles',
  dryness: 'Dryness',
};

/** A code the app does not know yet is spelled out ("new_thing" or "newThing" → "New thing"), never an error. */
export const nameOf = (code: string) => {
  if (NAMES[code]) {
    return NAMES[code];
  }
  const words = code.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Other';
};

/** "unknown" is "could not tell" (eyes covered, say): never shown as a finding (AI layer, Dec 2026). */
const LEVEL_WORDS: Record<string, string> = { none: 'Not seen', mild: 'Mild', moderate: 'Moderate', high: 'Pronounced', unsure: 'Not sure', unknown: 'Not assessed' };

/** Findings first, strongest first; then "not seen", then "not assessed". */
const ORDER: Record<string, number> = { high: 0, moderate: 1, mild: 2, none: 3, unknown: 4 };

export function sortedScanResults(results: ScanResult[]): ScanResult[] {
  return [...results].sort((a, b) => (ORDER[a.level] ?? 5) - (ORDER[b.level] ?? 5));
}

export const levelWords = (level: string) => LEVEL_WORDS[level] ?? 'Not assessed';

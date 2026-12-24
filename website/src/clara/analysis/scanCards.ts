import type { ScanResult } from '../api/endpoints';
import type { MetricIconName } from '../components/home/metricIcons';
import type { Recommendation } from '../data/recommendations';
import { levelWords, nameOf } from './scanResults';
import { METRIC_TITLES, type MetricId } from './types';

/** One tile on the scan result screen. */
export type ScanCard = {
  id: string;
  icon: MetricIconName;
  title: string;
  status: string;
  finding?: Recommendation;
  /** The AI could not check this area (makeup, a filter): shown as "Not seen", never with the phone's guess. */
  unchecked?: boolean;
};

/** A phone reading as the screen already shows it (redness, shine, dark circles, blemishes). */
type PhoneCard = {
  id: string;
  icon: MetricIconName;
  title: string;
  status: string;
  /** The phone could not read this area (face turned, too small): its note is a camera tip, not a result. */
  unavailable?: boolean;
};

const FOUND = ['mild', 'moderate', 'high'];
const STRENGTH: Record<string, number> = { high: 0, moderate: 1, mild: 2 };
const STATUS: Record<string, string> = {
  mild: 'Mild',
  moderate: 'Moderate',
  high: 'Pronounced',
};

/** The phone reading each AI code stands for, so the same thing is never shown twice. */
const SAME_AS_PHONE: Record<string, string> = {
  redness: 'redness',
  redness_sensitivity: 'redness',
  shine: 'shine',
  oiliness: 'shine',
  oiliness_shine: 'shine',
  dark_circles: 'darkCircles',
  darkCircles: 'darkCircles',
  blemishes: 'blemishes',
  acne_breakouts: 'blemishes',
};

/** The phone reading's id for an AI code that reads the same thing (redness, shine, dark circles, blemishes), else the code. */
export function phoneIdOf(code: string): string {
  return SAME_AS_PHONE[code] ?? code;
}

/** AI results it was sure enough of to count, found or not ("none" is a reading too: it looked and saw nothing). */
export function trustedResults(
  aiResults: ScanResult[] | null | undefined,
): ScanResult[] {
  return (aiResults ?? []).filter(
    result => result.level !== 'unknown' && result.confidence !== 'low',
  );
}

/**
 * Areas the AI said it could not check ("unknown": makeup, a filter, glasses, shadow). The phone's quick reading never
 * stands in for them, on any screen: it would show "Matte" or "Not noticeable" for an area nobody could see.
 */
export function blockedAreas(
  aiResults: ScanResult[] | null | undefined,
): Set<string> {
  const read = new Set(
    trustedResults(aiResults).map(result => phoneIdOf(result.code)),
  );
  return new Set(
    (aiResults ?? [])
      .filter(result => result.level === 'unknown')
      .map(result => phoneIdOf(result.code))
      .filter(id => !read.has(id)),
  );
}

const ICON: Record<string, MetricIconName> = {
  redness: 'drop',
  shine: 'sun',
  darkCircles: 'eye',
  blemishes: 'waves',
  comedones: 'dots',
  enlarged_pores: 'dots',
  fine_lines: 'lines',
  uneven_texture: 'grain',
  dark_spots: 'patch',
  patchy_pigmentation: 'patch',
  dryness_dehydration: 'drop',
};

/** The line icon for an AI concern code, the same one its tile uses. */
export function iconOf(code: string): MetricIconName {
  return ICON[phoneIdOf(code)] ?? ICON[code] ?? 'dots';
}

/** Tile titles fit one line of a 170pt tile; the sheet and the list use the full names. */
const SHORT: Record<string, string> = {
  comedones: 'Blackheads',
  enlarged_pores: 'Pores',
  patchy_pigmentation: 'Pigmentation',
  uneven_texture: 'Texture',
  dryness_dehydration: 'Dryness',
  dark_spots: 'Dark spots',
  fine_lines: 'Fine lines',
};

/** Inside a sentence the short names read badly ("mild pores"), so these few say a little more. */
const IN_A_SENTENCE: Record<string, string> = {
  comedones: 'Blackheads and whiteheads',
  enlarged_pores: 'Enlarged pores',
  patchy_pigmentation: 'Patchy pigmentation',
  uneven_texture: 'Uneven texture',
};

/** Cosmetic wording only: never a diagnosis, never "treat" or "cure". */
const ADVICE: Record<string, string> = {
  comedones:
    'A gentle cleanser and a salicylic acid (BHA) product can help keep pores clear. Avoid squeezing.',
  enlarged_pores:
    'Niacinamide, a BHA and a light, oil-free moisturizer can help pores look smaller.',
  fine_lines:
    'A retinol at night, a ceramide moisturizer and daily SPF can help soften the look of fine lines.',
  patchy_pigmentation:
    'Vitamin C, azelaic acid or niacinamide and daily SPF 50+ can help even the look of tone. Larger or changing patches are worth showing to a dermatologist.',
  dark_spots:
    'Vitamin C or niacinamide and daily SPF can help even out the look of spots.',
  uneven_texture:
    'A gentle exfoliant a few times a week and a good moisturizer can help skin feel smoother.',
  dryness_dehydration:
    'A hydrating serum and a richer moisturizer can help skin feel comfortable.',
  redness_sensitivity: 'Consider fragrance-free, gentle options.',
  oiliness_shine: 'A light, oil-free moisturizer may help balance it.',
  acne_breakouts: 'Keep care simple and introduce products slowly.',
  dark_circles: 'Rest, hydration and daily SPF can help.',
};

/** "mild redness", "noticeable breakouts": reads right for every finding name. */
function amountOf(level: string): string {
  return (STATUS[level] ?? 'some').toLowerCase();
}

function aiFinding(result: ScanResult): Recommendation {
  const name = nameOf(result.code);
  const advice =
    ADVICE[result.code] ?? 'Clara picked products with this in mind.';
  return {
    id: result.code,
    title: name,
    description: `Clara saw ${amountOf(result.level)} ${(
      IN_A_SENTENCE[result.code] ?? name
    ).toLowerCase()} in this photo. ${advice}`,
  };
}

/**
 * Whether the AI counts this as a finding: mild or stronger, and not something it was unsure of. The one rule every
 * screen uses, so the tiles, the report and anything else that lists findings always agree.
 */
export function isFound(result: ScanResult): boolean {
  return FOUND.includes(result.level) && result.confidence !== 'low';
}

/** What the AI found, strongest first. */
export function foundByStrength(
  aiResults: ScanResult[] | null | undefined,
): ScanResult[] {
  return (aiResults ?? [])
    .filter(isFound)
    .sort((a, b) => (STRENGTH[a.level] ?? 3) - (STRENGTH[b.level] ?? 3));
}

/** One note per issue the AI found, strongest first, worded as on the scan result sheet (for the skin report). */
export function aiFindings(
  aiResults: ScanResult[] | null | undefined,
): Recommendation[] {
  return foundByStrength(aiResults).map(aiFinding);
}

/** How many tiles there always are: the four everyday areas fill in when the AI found fewer real concerns. */
const USUAL_TILES = 4;

/**
 * The tiles on the scan result screen, the same rule everywhere (the Scan tab shows them):
 * - Fewer than four real findings: the AI's findings first, strongest first, then the usual four areas (redness, shine,
 *   dark circles, blemishes) fill up to four tiles. A usual area takes the AI's word for it where the AI read it
 *   ("Not seen"), and says "Not seen" where the AI could not check it (makeup, a filter): never the phone's guess.
 * - Four or more real findings: every one of them, strongest first, and none of the usual areas.
 * Without an AI reading the tiles are the phone's four readings, as before.
 */
export function scanCards(
  phone: PhoneCard[],
  aiResults: ScanResult[] | null | undefined,
): ScanCard[] {
  const found = foundByStrength(aiResults);
  const blocked = blockedAreas(aiResults);
  const aiLevel = new Map(
    trustedResults(aiResults).map(
      result => [phoneIdOf(result.code), result.level] as [string, string],
    ),
  );
  const usual: ScanCard[] = phone.map(card => {
    // With an AI reading, an area neither the AI nor the phone could read is simply not seen: a camera tip such as "Face
    // the camera straight" on a tile reads like a fault in a photo the AI read fine.
    if (blocked.has(card.id) || (aiLevel.size > 0 && card.unavailable)) {
      return { ...card, status: 'Not seen', unchecked: true };
    }
    const level = aiLevel.get(card.id);
    return level !== undefined && !FOUND.includes(level)
      ? { ...card, status: levelWords(level) }
      : card;
  });
  const cards: ScanCard[] = found.map(result => {
    const phoneId = SAME_AS_PHONE[result.code];
    const phoneCard = phoneId
      ? phone.find(card => card.id === phoneId)
      : undefined;
    return {
      id: phoneId ?? result.code,
      icon: phoneCard?.icon ?? ICON[result.code] ?? 'dots',
      title: phoneCard?.title ?? SHORT[result.code] ?? nameOf(result.code),
      status: STATUS[result.level] ?? 'Seen',
      // The sheet says what the AI saw, even where the phone read the same thing differently.
      finding: aiFinding(result),
    };
  });
  if (cards.length >= USUAL_TILES) {
    return cards;
  }
  const shown = new Set(cards.map(card => card.id));
  usual
    .filter(card => !shown.has(card.id))
    .forEach(card => {
      if (cards.length < USUAL_TILES) {
        cards.push(card);
      }
    });
  return cards;
}

/** One row of "what the scan assessed": the area, its level in words, and whether it counts as a finding. */
export type AssessedRow = { name: string; level: string; found: boolean };
const ROW_ORDER: Record<string, number> = {
  high: 0,
  moderate: 1,
  mild: 2,
  none: 3,
  unsure: 4,
  unknown: 5,
};

/**
 * Everything a scan assessed, by the same rule as the tiles: the AI's readings it was sure of, then the phone's readings
 * for areas the AI did not read. Findings the AI was unsure of are left out here too, so no list ever shows a finding the
 * tiles hide. Strongest first.
 */
export function assessedList(
  phone: { id: string; level: string }[],
  aiResults: ScanResult[] | null | undefined,
): AssessedRow[] {
  const ai = trustedResults(aiResults);
  const covered = new Set(ai.map(result => phoneIdOf(result.code)));
  const blocked = blockedAreas(aiResults);
  const read = (level: string) =>
    ROW_ORDER[level] !== undefined && level !== 'unsure' && level !== 'unknown';
  const fromPhone = phone.filter(
    reading =>
      !covered.has(reading.id) &&
      !blocked.has(reading.id) &&
      read(reading.level),
  );
  const filled = new Set([...covered, ...fromPhone.map(reading => reading.id)]);
  // What the AI was unsure of, or could not read, in an area nothing else read: listed as such, never as a finding.
  const unsure = (aiResults ?? [])
    .filter(
      result => !ai.includes(result) && !filled.has(phoneIdOf(result.code)),
    )
    // One row per area: "redness" and "redness_sensitivity" are the same area.
    .filter(
      (result, index, all) =>
        all.findIndex(other => phoneIdOf(other.code) === phoneIdOf(result.code)) === index,
    )
    .map(result => ({
      name: nameOf(result.code),
      level: result.level === 'unknown' ? 'unknown' : 'unsure',
    }));
  const unread = phone
    .filter(
      reading =>
        !filled.has(reading.id) &&
        !(aiResults ?? []).some(
          result => phoneIdOf(result.code) === reading.id,
        ),
    )
    .map(reading => ({
      name: METRIC_TITLES[reading.id as MetricId] ?? nameOf(reading.id),
      level: 'unknown',
    }));
  const rows = [
    ...ai.map(result => ({ name: nameOf(result.code), level: result.level })),
    ...fromPhone.map(reading => ({
      name: METRIC_TITLES[reading.id as MetricId] ?? nameOf(reading.id),
      level: reading.level,
    })),
    ...unsure,
    ...unread,
  ];
  return rows
    .sort((a, b) => ROW_ORDER[a.level] - ROW_ORDER[b.level])
    .map(row => ({
      name: row.name,
      level: levelWords(row.level),
      found: FOUND.includes(row.level),
    }));
}

/** The one line under "What your scan saw" naming the areas the scan could not see: the same words in the app and the PDF. */
export function unseenLine(seenCount: number, unchecked: string[]): string | undefined {
  if (!unchecked.length) {
    return undefined;
  }
  if (!seenCount) {
    return 'Nothing could be seen clearly in this photo.';
  }
  return unchecked.length > 3
    ? 'Everything else was not seen clearly in this photo.'
    : `Not seen clearly in this photo: ${unchecked.join(', ')}.`;
}

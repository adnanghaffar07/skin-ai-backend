import { Metric, Scan } from '../data/scanResult';
import { Recommendation } from '../data/recommendations';
import { StoredScan } from '../store/ScansContext';
import { dayMonthYear } from '../utils/dates';
import type { SkinProfile } from '../profile/skinProfile';
import { scanPhotoUri } from './scanPhotoFiles';
import type { ScanResult } from '../api/endpoints';
import { aiFindings, blockedAreas, phoneIdOf, trustedResults } from './scanCards';
import { nameOf } from './scanResults';
import { MetricId, MetricReading, METRIC_TITLES, PhotoIssue } from './types';

const ICONS: Record<MetricId, Metric['icon']> = { redness: 'sun', shine: 'drop', darkCircles: 'eye', blemishes: 'waves' };

const ISSUE_TEXT: Record<PhotoIssue, string> = {
  'too-dark': 'Photo is dark, readings may be off',
  'too-bright': 'Photo is very bright, readings may be off',
  blurry: 'Photo is blurry, readings may be off',
  'face-small': 'Face is far away, readings may be off',
  'face-turned': 'Face is turned, some readings skipped',
  'face-tilted': 'Head is tilted, readings may be off',
  'face-cut-off': 'Part of the face is out of frame',
  'multiple-faces': 'More than one face in the photo',
  'face-unclear': 'Face is not clear, readings may be off',
  'uneven-light': 'Light is uneven, readings may be off',
  'tinted-light': 'Colored light, readings may be off',
  eyewear: 'Glasses cover the eyes, readings may be off',
};

/** What to say under the scan date: how good the photo was. */
export const photoNote = (issues: PhotoIssue[]) => (issues.length ? ISSUE_TEXT[issues[0]] : 'Clear photo');

const dateOf = (iso: string) => {
  const date = new Date(iso);
  return dayMonthYear(date).replace(/ \d{4}$/, '');
};

/** The skin type is what the person said in the questionnaire; a photo cannot tell whether skin is dry or oily underneath. */
export const skinTypeLabel = (answer?: string) => (answer && answer !== 'Not sure' ? `${answer.replace(' / Balanced', '')} skin` : 'Your skin');

/** A scan made on this phone, in the shape the result screens already use. */
export function scanFromStored(stored: StoredScan, skinTypeAnswer?: string): Scan {
  const { analysis } = stored;
  return {
    id: stored.id,
    dateLabel: dateOf(analysis.at),
    skinType: skinTypeLabel(skinTypeAnswer),
    skinNote: photoNote(analysis.issues),
    photoUri: scanPhotoUri(stored.photoUri),
    levels: analysis.metrics.map(reading => ({ id: reading.id, level: reading.level })),
    metrics: analysis.metrics.map(reading => ({ id: reading.id, icon: ICONS[reading.id], title: METRIC_TITLES[reading.id], status: reading.note, unavailable: reading.level === 'unavailable' })),
  };
}

const ADVICE: Record<MetricId, string> = {
  redness: 'Consider fragrance-free, gentle options.',
  shine: 'A light, oil-free moisturizer may help balance it.',
  darkCircles: 'Rest, hydration and daily SPF can help.',
  blemishes: 'Keep care simple and introduce products slowly.',
};

const LEVEL_TEXT: Record<string, string> = { mild: 'A little', moderate: 'Some', high: 'Quite a lot of' };

const describe = (reading: MetricReading) => {
  const how = LEVEL_TEXT[reading.level] ?? 'Some';
  switch (reading.id) {
    case 'redness':
      return `${how} redness is visible on the cheeks.`;
    case 'shine':
      return `${how} shine shows on the forehead and nose.`;
    case 'darkCircles':
      return `${how} darkness shows under the eyes.`;
    default:
      return reading.count ? `${reading.count} small spots were noticed.` : 'A few small spots were noticed.';
  }
};

/** Scores this close together are treated as the same: lighting alone moves a reading by about this much. */
const SAME_SCORE_MARGIN = 10;

export type MetricChange = { id: string; title: string; direction: 'lower' | 'same' | 'higher' };

/** How each reading moved between two scans. A reading missing from either scan is left out rather than guessed. */
const LEVEL_RANK: Record<string, number> = { none: 0, mild: 1, moderate: 2, high: 3 };

/**
 * What changed between two scans, area by area. Where the AI read both photos its levels are compared, so the change
 * agrees with the tiles; where it read neither, the phone's scores; where it read only one, the area is left out
 * (a phone score against an AI level would say nothing true).
 */
export function compareScans(
  latest: StoredScan,
  previous: StoredScan,
  aiLatest?: ScanResult[] | null,
  aiPrevious?: ScanResult[] | null,
): MetricChange[] {
  const levels = (results: ScanResult[] | null | undefined) =>
    new Map(trustedResults(results).map(result => [phoneIdOf(result.code), result.level] as [string, string]));
  const now = levels(aiLatest);
  const before = levels(aiPrevious);
  // An area the AI could not check in either photo is left out: the phone's score of it is not trusted.
  const blocked = new Set([...blockedAreas(aiLatest), ...blockedAreas(aiPrevious)]);
  const fromPhone = latest.analysis.metrics.flatMap((reading): MetricChange[] => {
    if (now.has(reading.id) || before.has(reading.id) || blocked.has(reading.id)) {
      return [];
    }
    const earlier = previous.analysis.metrics.find(item => item.id === reading.id)?.score;
    if (reading.score === undefined || earlier === undefined) {
      return [];
    }
    const difference = reading.score - earlier;
    const direction = Math.abs(difference) < SAME_SCORE_MARGIN ? 'same' : difference < 0 ? 'lower' : 'higher';
    return [{ id: reading.id, title: METRIC_TITLES[reading.id as MetricId], direction }];
  });
  const fromAi = [...now].flatMap(([id, level]): MetricChange[] => {
    const earlier = before.get(id);
    if (earlier === undefined) {
      return [];
    }
    const difference = LEVEL_RANK[level] - LEVEL_RANK[earlier];
    const direction = difference === 0 ? 'same' : difference < 0 ? 'lower' : 'higher';
    return [{ id, title: METRIC_TITLES[id as MetricId] ?? nameOf(id), direction }];
  });
  return [...fromAi, ...fromPhone];
}

const CHANGE_TEXT: Record<MetricChange['direction'], string> = {
  lower: 'lower than your last scan',
  same: 'about the same as your last scan',
  higher: 'higher than your last scan',
};

/** "Dark circles look", "Fine lines look", "Redness looks": plural titles take "look". */
const plural = (title: string) => /s$/.test(title) && !/ss$/.test(title);

export const describeChange = (change: MetricChange) =>
  `${change.title} ${plural(change.title) ? 'look' : 'looks'} ${CHANGE_TEXT[change.direction]}`;

/** Shown wherever someone reports a reaction: products are not the answer to a severe reaction or a changing spot. */
export const SEVERE_REACTION_ADVICE =
  'If a reaction was severe, keeps coming back, or you notice a spot or mole that changes, please see a doctor or dermatologist before trying new products.';

export const NOTHING_STANDS_OUT: Recommendation = { id: 'clear', title: 'Nothing stands out', description: 'Your skin looks calm in this photo. Keep your routine simple.' };

/**
 * What a photo showed, by the same rule as the tiles and the PDF: the AI's findings, then the phone's for areas the AI
 * neither read nor was blocked from. Without an AI reading, the phone's findings.
 */
export function photoFindings(metrics: MetricReading[], results: ScanResult[] | null | undefined): Recommendation[] {
  const fromAi = aiFindings(results);
  const covered = new Set(trustedResults(results).map(result => phoneIdOf(result.code)));
  const blocked = blockedAreas(results);
  const fromPhone = metrics
    .filter(reading => FOUND_LEVELS.includes(reading.level) && !covered.has(reading.id) && !blocked.has(reading.id))
    .map(findingFor);
  return [...fromAi, ...fromPhone];
}

const FOUND_LEVELS = ['mild', 'moderate', 'high'];
/** The scan concern each questionnaire note is about: dropped once the AI read that area, so nothing is said twice. */
const ANSWER_CODE: Record<string, string> = {
  'a-hydration': 'dryness_dehydration',
  'a-lines': 'fine_lines',
  'a-spots': 'dark_spots',
  'a-texture': 'uneven_texture',
};

/** The questionnaire notes, without those the AI already read from the photo. */
export function answerNotesFor(profile: SkinProfile, results: ScanResult[] | null | undefined): Recommendation[] {
  const read = new Set(trustedResults(results).map(result => result.code));
  return answerNotes(profile).filter(note => !read.has(ANSWER_CODE[note.id]));
}

/**
 * Lines for what a photo cannot show but the person told us in the questionnaire (dry skin, fine lines, dark spots, texture, age).
 * They say so ("From your answers") so nobody thinks the photo measured them.
 */
export function answerNotes(profile: SkinProfile): Recommendation[] {
  const notes: Recommendation[] = [];
  if (profile.skinType === 'dry' || profile.concerns.includes('dryness')) {
    notes.push({ id: 'a-hydration', title: 'Hydration', description: 'From your answers: your skin tends to feel dry. A photo cannot measure hydration, so moisturize morning and night.' });
  }
  if (profile.concerns.includes('fine-lines')) {
    notes.push({ id: 'a-lines', title: 'Fine lines', description: 'From your answers: fine lines are a concern. Daily SPF helps most; bring in any strong active slowly.' });
  }
  if (profile.concerns.includes('dark-spots')) {
    notes.push({ id: 'a-spots', title: 'Dark spots', description: 'From your answers: dark spots are a concern. Daily SPF stops them darkening; vitamin C can help even tone.' });
  }
  if (profile.concerns.includes('texture')) {
    notes.push({ id: 'a-texture', title: 'Texture', description: 'From your answers: texture is a concern. A gentle exfoliant once or twice a week can help; start slowly.' });
  }
  if (profile.hadReaction) {
    notes.push({ id: 'a-reaction', title: 'Past reactions', description: SEVERE_REACTION_ADVICE });
  }
  if (profile.ageBand === 'mature') {
    notes.push({ id: 'a-age', title: 'For your age', description: 'Skin gets drier with time. Hydration and daily SPF matter most.' });
  } else if (profile.ageBand === 'under-18') {
    notes.push({ id: 'a-age', title: 'For your age', description: 'Keep it simple and gentle: cleanser, moisturizer and SPF. Skip strong actives.' });
  }
  return notes;
}

/** One reading as a finding for the detail sheet: what it found and a gentle suggestion, or that nothing needs work. */
export function findingFor(reading: MetricReading): Recommendation {
  const found = reading.level === 'mild' || reading.level === 'moderate' || reading.level === 'high';
  const description =
    reading.level === 'unavailable'
      ? 'This could not be read from the photo. A well-lit, front-facing photo gives the clearest result.'
      : found
        ? `${describe(reading)} ${ADVICE[reading.id]}`
        : `${reading.note}: nothing to work on here in this photo. ${ADVICE[reading.id]}`;
  return { id: reading.id, title: METRIC_TITLES[reading.id], description };
}

import type { Product } from '../data/products';
import type { Concern, SkinProfile } from './skinProfile';

type Reading = { id: string; level: string; score?: number };

const STRONG = ['high', 'moderate'];

/**
 * A focus for each finding, in the order they win a tie. The ids are the shared findings' (hooks/useFindings): the phone's
 * four, or the AI's code for what only the AI reads.
 */
const FOCUS: [string, { title: string; body: string }][] = [
  ['redness', { title: 'Calm your redness', body: 'Choose gentle, fragrance-free products today.' }],
  ['blemishes', { title: 'Keep breakouts in check', body: 'Cleanse gently and try not to pick.' }],
  ['comedones', { title: 'Keep pores clear', body: 'Cleanse gently and skip squeezing.' }],
  ['patchy_pigmentation', { title: 'Protect your tone', body: 'Daily SPF 50+ stops patches from darkening.' }],
  ['dark_spots', { title: 'Protect your tone', body: 'Daily SPF stops dark spots from darkening.' }],
  ['fine_lines', { title: 'Protect and hydrate', body: 'SPF and a good moisturizer help the most.' }],
  ['dryness_dehydration', { title: 'Keep hydration up', body: 'Moisturize morning and night.' }],
  ['uneven_texture', { title: 'Smooth your texture', body: 'Go gently with exfoliants, once or twice a week.' }],
  ['enlarged_pores', { title: 'Keep pores clear', body: 'A light, oil-free moisturizer and gentle cleansing help.' }],
  ['darkCircles', { title: 'Look after under-eye skin', body: 'Sleep, water and daily SPF help most.' }],
  ['shine', { title: 'Balance the shine', body: 'A light, oil-free moisturizer keeps it comfortable.' }],
];

/** The focus text for one finding id (web demo backend: its stand-in AI wellness notes reuse these words). */
export const focusFor = (id: string) => FOCUS.find(([key]) => key === id)?.[1];

/** The scan areas behind each questionnaire concern. */
const CONCERN_AREAS: Partial<Record<Concern, string[]>> = {
  redness: ['redness'],
  acne: ['blemishes', 'comedones'],
  oiliness: ['shine', 'enlarged_pores'],
  'dark-spots': ['dark_spots', 'patchy_pigmentation'],
  'fine-lines': ['fine_lines'],
  texture: ['uneven_texture'],
  dryness: ['dryness_dehydration'],
};

/**
 * The one thing to put first today: the strongest finding from the latest scan (moderate or more), and otherwise the
 * questionnaire. Pass the shared findings (hooks/useFindings) so the focus agrees with the scan tiles.
 */
export function skinFocus(profile: SkinProfile, readings: Reading[] = []): { title: string; body: string } | undefined {
  const level = (id: string) => readings.find(reading => reading.id === id)?.level ?? '';
  // Mild findings count too (after the stronger ones): otherwise the focus came from the answers and could name an area
  // the scan did not find.
  for (const strength of [...STRONG, 'mild']) {
    const hit = FOCUS.find(([id]) => level(id) === strength);
    if (hit) {
      return hit[1];
    }
  }
  const wanted: Concern[] = [...profile.goals, ...profile.concerns, ...(profile.skinType === 'dry' ? (['dryness'] as Concern[]) : []), ...(profile.skinType === 'oily' ? (['oiliness'] as Concern[]) : [])];
  // A concern the scan looked at and found clear ("Not seen") is not put first today.
  const seenClear = (concern: Concern) => (CONCERN_AREAS[concern] ?? []).some(id => level(id) === 'none');
  const top = wanted.find(concern => !seenClear(concern));
  const byConcern: Partial<Record<Concern, { title: string; body: string }>> = {
    dryness: { title: 'Keep hydration up', body: 'Your skin tends to feel dry, so moisturize morning and night.' },
    acne: { title: 'Keep skin clear', body: 'A gentle cleanse twice a day keeps breakouts down.' },
    redness: { title: 'Keep skin calm', body: 'Stay with gentle, fragrance-free care.' },
    'dark-spots': { title: 'Protect your tone', body: 'Daily SPF stops dark spots from darkening.' },
    'fine-lines': { title: 'Protect and hydrate', body: 'SPF and a good moisturizer help the most.' },
    texture: { title: 'Smooth your texture', body: 'Go gently with exfoliants, once or twice a week.' },
    oiliness: { title: 'Balance the shine', body: 'A light, oil-free moisturizer keeps it comfortable.' },
  };
  if (top && byConcern[top]) {
    return byConcern[top];
  }
  return readings.length ? { title: 'Keep your routine steady', body: 'Small daily steps give the best results.' } : undefined;
}

const GOAL_WORDS: Record<Concern, string> = {
  dryness: 'better hydration',
  acne: 'clearer skin',
  redness: 'calmer skin',
  'dark-spots': 'an even tone',
  'fine-lines': 'smoother skin',
  texture: 'smoother texture',
  oiliness: 'balanced shine',
};

/** The two lines under "Your skin, cared for daily" on the Routine tab. */
export function routineSubtitle(profile: SkinProfile, hasScan: boolean): string {
  // The line has to stay clear of the bottles in the banner, so with several goals only the first is named.
  const picked = profile.goals.length ? profile.goals : profile.concerns.slice(0, 1);
  if (picked.length) {
    return picked.length > 1 ? `Shaped around your goals:\n${GOAL_WORDS[picked[0]]} and more.` : `Shaped around your goal:\n${GOAL_WORDS[picked[0]]}.`;
  }
  if (profile.routineLevel === 'none' || profile.routineLevel === 'basic') {
    return 'A simple start: gentle steps\nto build the habit.';
  }
  return hasScan ? 'A routine shaped around\nyour latest skin scan.' : 'A routine shaped around\nyour skin.';
}

/** The first product of a kind in an ordered list (best match first). */
export const firstOf = (ordered: Product[], category: Product['category'], skip?: (product: Product) => boolean) =>
  ordered.find(product => product.category === category && !(skip && skip(product)));

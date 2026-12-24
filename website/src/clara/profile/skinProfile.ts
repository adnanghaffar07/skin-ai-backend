/**
 * What the questionnaire answers (and the saved Skin preferences) mean for the app: concerns, goals, things to avoid,
 * a budget and so on. Pure functions, no React, so the rules can be checked on their own.
 */
export type Concern = 'acne' | 'dark-spots' | 'dryness' | 'fine-lines' | 'redness' | 'texture' | 'oiliness';
/** `acids` and `retinol` are the strong actives; the other two are common irritants. */
export type Ingredient = 'fragrance' | 'retinol' | 'acids' | 'essential-oils';
export type ProductInterest = 'Cleansers' | 'Moisturizers' | 'Serums' | 'Sunscreens' | 'Exfoliants';
export type Answers = Record<string, string[] | undefined>;

export type SkinProfile = {
  /** False when nothing was answered, so nothing should be personalised. */
  hasAnswers: boolean;
  ageBand?: 'under-18' | 'adult' | 'mature';
  skinType?: 'oily' | 'dry' | 'combination' | 'normal';
  concerns: Concern[];
  /** What the person wants most: their saved skin goals, or else the goal they gave in the questionnaire. */
  goals: Concern[];
  sensitivity?: 'very' | 'sometimes' | 'rarely';
  /** They have reacted to something but do not know what, so common irritants are best avoided. */
  unsureReaction: boolean;
  /** They said yes to having had a skincare reaction (known cause or not). */
  hadReaction: boolean;
  /** Ingredients they said they react to (Skin preferences). */
  avoid: Ingredient[];
  /**
   * The monthly budget for the whole routine, at Clara's prices: 20, 50 or 100. Undefined for "$100+", "No fixed budget"
   * or no answer. A single product costing more than this is "above your budget".
   */
  budgetCeiling?: number;
  /** The kinds of product they asked for; undefined means any. */
  interests?: ProductInterest[];
  routineLevel?: 'none' | 'basic' | 'steady' | 'full';
};

export type Preferences = { goals?: string[]; sensitivities?: string[] };

const has = (value: string, word: string) => value.toLowerCase().includes(word);
const first = (answers: Answers, id: string) => answers[id]?.[0];

const CONCERN_WORDS: [string, Concern][] = [
  ['acne', 'acne'],
  ['breakouts', 'acne'],
  ['hydration', 'dryness'],
  ['dark spots', 'dark-spots'],
  ['dryness', 'dryness'],
  ['fine lines', 'fine-lines'],
  ['redness', 'redness'],
  ['texture', 'texture'],
];

const concernsFrom = (options: string[] = []) => {
  const found: Concern[] = [];
  options.forEach(option => CONCERN_WORDS.forEach(([word, concern]) => has(option, word) && !found.includes(concern) && found.push(concern)));
  return found;
};

/** The four chips on Skin preferences, and the concerns each one stands for. */
export const GOAL_CHIPS: Record<string, Concern[]> = {
  hydration: ['dryness'],
  'calm-redness': ['redness'],
  'even-tone': ['dark-spots', 'texture'],
  'clearer-skin': ['acne'],
};

export const SENSITIVITY_CHIPS: Record<string, Ingredient> = {
  fragrance: 'fragrance',
  retinol: 'retinol',
  'essential-oils': 'essential-oils',
};

/** Which Skin preferences chips match what the person said in the questionnaire (used until they save their own). */
export function chipsFromAnswers(answers: Answers): string[] {
  const wanted = [...concernsFrom(answers.concerns), ...concernsFrom(answers.goal)];
  return Object.entries(GOAL_CHIPS)
    .filter(([, concerns]) => concerns.some(concern => wanted.includes(concern)))
    .map(([id]) => id);
}

export function buildProfile(answers: Answers, prefs: Preferences = {}): SkinProfile {
  const hasAnswers = Object.values(answers).some(list => list && list.length > 0);

  const age = first(answers, 'age');
  const ageBand = !age ? undefined : has(age, 'under') ? 'under-18' : has(age, '45') || has(age, '55') ? 'mature' : 'adult';

  const type = first(answers, 'skinType');
  const skinType = !type ? undefined : has(type, 'oily') ? 'oily' : has(type, 'dry') ? 'dry' : has(type, 'combination') ? 'combination' : has(type, 'normal') ? 'normal' : undefined;

  const sens = first(answers, 'sensitivity');
  const sensitivity = !sens ? undefined : has(sens, 'very') ? 'very' : has(sens, 'sometime') ? 'sometimes' : has(sens, 'rar') ? 'rarely' : undefined;

  const reaction = first(answers, 'reactions');
  const unsureReaction = !!reaction && has(reaction, 'not sure what caused');
  const hadReaction = !!reaction && reaction.startsWith('Yes');

  const budget = first(answers, 'budget');
  const budgetCeiling = !budget ? undefined : has(budget, 'under') ? 20 : budget.startsWith('$20') ? 50 : budget.startsWith('$50') ? 100 : undefined;

  const wantedTypes = (answers.products ?? []).filter(option => !has(option, 'not sure'));
  const interests = wantedTypes.length ? (wantedTypes.filter(option => ['Cleansers', 'Moisturizers', 'Serums', 'Sunscreens', 'Exfoliants'].includes(option)) as ProductInterest[]) : undefined;

  const routine = first(answers, 'routine');
  const routineLevel = !routine
    ? undefined
    : has(routine, "don't have") ? 'none'
    : has(routine, 'only') ? 'basic'
    : routine.trim() === 'Cleanser + moisturizer' ? 'steady'
    : 'full';

  // Saved Skin preferences win; until then the questionnaire's own goal answer is used.
  const goals = prefs.goals ? prefs.goals.flatMap(id => GOAL_CHIPS[id] ?? []) : concernsFrom(answers.goal);
  const avoid = (prefs.sensitivities ?? []).map(id => SENSITIVITY_CHIPS[id]).filter(Boolean);

  return {
    hasAnswers,
    ageBand,
    skinType,
    concerns: concernsFrom(answers.concerns),
    goals: [...new Set(goals)],
    sensitivity,
    unsureReaction,
    hadReaction,
    avoid,
    budgetCeiling,
    interests: interests && interests.length ? interests : undefined,
    routineLevel,
  };
}

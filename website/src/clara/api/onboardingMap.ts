import { FormAnswer, Questionnaire } from './endpoints';

/**
 * The questionnaire in the app and the questionnaire on the server describe the same ten questions with different
 * names. This file is the translation: the app's question ids and option texts on one side, the server's question keys
 * and option codes on the other. The codes are the ones GET /questionnaires/onboarding/active returns.
 */
type Answers = Record<string, string[]>;

type Pair = [label: string, code: string];

const QUESTIONS: Record<string, { key: string; options: Pair[] }> = {
  age: {
    key: 'age_range',
    // "34-44" is the old label, still saved on phones that answered before it was corrected.
    options: [['Under 18', 'under_18'], ['18-24', 'age_18_24'], ['25-34', 'age_25_34'], ['35-44', 'age_34_44'], ['34-44', 'age_34_44'], ['45-54', 'age_45_54'], ['55+', 'age_55_plus']],
  },
  skinType: {
    key: 'skin_type',
    options: [['Oily', 'oily'], ['Dry', 'dry'], ['Combination', 'combination'], ['Normal / Balanced', 'normal'], ['Not sure', 'not_sure']],
  },
  concerns: {
    key: 'skin_concerns',
    options: [
      ['Acne & breakouts', 'acne_breakouts'],
      ['Dark spots / pigmentation', 'dark_spots'],
      ['Dryness & dehydration', 'dryness_dehydration'],
      ['Fine lines & wrinkles', 'fine_lines'],
      ['Redness & sensitivity', 'redness_sensitivity'],
      ['Uneven texture', 'uneven_texture'],
      ['None / General maintenance', 'none_general_maintenance'],
    ],
  },
  sensitivity: {
    key: 'sensitivity_level',
    options: [['Very sensitive', 'very_sensitive'], ['Sometimes sensitive', 'sometimes_sensitive'], ['Rarely sensitive', 'rarely_sensitive'], ['Not sure', 'not_sure']],
  },
  goal: {
    key: 'primary_goal',
    options: [
      ['Reduce breakouts', 'reduce_breakouts'],
      ['Improve skin hydration', 'improve_hydration'],
      ['Improve appearance of dark spots', 'improve_dark_spots'],
      ['Reduce appearance of fine lines', 'reduce_fine_lines'],
      ['Build a healthy daily routine', 'build_daily_routine'],
      ['Maintain my current skin', 'maintain_current_skin'],
    ],
  },
  routine: {
    key: 'current_routine',
    options: [
      ["I don't have a routine", 'none'],
      ['Only cleanser or face wash', 'cleanser_only'],
      ['Cleanser + moisturizer', 'cleanser_moisturizer'],
      ['Cleanser + moisturizer + sunscreen', 'cleanser_moisturizer_spf'],
      ['I use multiple skincare products', 'multi_product'],
    ],
  },
  reactions: {
    key: 'reaction_history',
    options: [
      ['Yes, I know which ingredients/products', 'knows_ingredient'],
      ["Yes, but I'm not sure what caused it", 'unknown_cause'],
      ['No known reactions', 'no_known_reactions'],
      ['Not sure', 'not_sure'],
    ],
  },
  budget: {
    key: 'monthly_budget',
    options: [['Under $20', 'under_20'], ['$20–$50', '20_50'], ['$50-$100', '50_100'], ['$100+', '100_plus'], ['No fixed budget', 'no_budget']],
  },
  products: {
    key: 'product_interests',
    options: [
      ['Cleansers', 'cleansers'],
      ['Moisturizers', 'moisturizers'],
      ['Serums', 'serums'],
      ['Sunscreens', 'sunscreens'],
      ['Exfoliants', 'exfoliants'],
      ['Not sure — recommend for me', 'recommend_for_me'],
    ],
  },
};

/** Where the optional "which product or ingredient?" text is kept among the answers on the phone. */
export const REACTION_DETAILS_ID = 'reactionDetails';
export const REACTION_DETAILS_MAX = 500;
const REACTION_YES_CODES = ['knows_ingredient', 'unknown_cause'];
/** Answers the server will not accept next to another option. Phones may still hold such a mix from an earlier version. */
const EXCLUSIVE_CODES = ['recommend_for_me', 'none_general_maintenance'];

/** The server's key for one of the app's question ids ("skinType" -> "skin_type"). */
export const serverKeyFor = (id: string) => QUESTIONS[id]?.key;

/** The server's keys, in the order the form lists them. */
export const SERVER_QUESTION_KEYS = [...Object.values(QUESTIONS).map(question => question.key), 'face_scan_opt_in'];

/**
 * The form to send after sign-up. The server wants one option for the goal, so the first goal the person picked goes
 * there; the others travel as skin goals in the preferences. Questions left unanswered are left out.
 */
export function buildOnboardingAnswers(answers: Answers, tookScan: boolean, server?: Questionnaire | null): FormAnswer[] {
  const form: FormAnswer[] = [];
  Object.entries(QUESTIONS).forEach(([id, question]) => {
    let labels = answers[id] ?? [];
    if (id === 'goal') {
      labels = labels.slice(0, 1);
    }
    // The server's own option list is asked first; the table above covers a phone that has not reached the server yet.
    const serverOptions = server?.questions.find(item => item.key === question.key)?.options ?? [];
    const mapped = labels
      .map(label => serverOptions.find(option => option.label === label)?.code ?? question.options.find(([text]) => text === label)?.[1])
      .filter((code): code is string => !!code);
    const codes = mapped.length > 1 ? mapped.filter(code => !EXCLUSIVE_CODES.includes(code)) : mapped;
    if (codes.length) {
      const details = id === 'reactions' && REACTION_YES_CODES.includes(codes[0]) ? answers[REACTION_DETAILS_ID]?.[0]?.trim() : undefined;
      form.push({ question_key: question.key, option_codes: codes, ...(details ? { text_value: details } : {}) });
    }
  });
  form.push({ question_key: 'face_scan_opt_in', option_codes: [tookScan ? 'start_scan' : 'continue_without_scan'] });
  return form;
}

/** The server's answers back in the app's own question ids and texts (used when someone signs in on a phone with no answers yet). */
export function answersFromForm(form: FormAnswer[], server?: Questionnaire | null): Answers {
  const answers: Answers = {};
  Object.entries(QUESTIONS).forEach(([id, question]) => {
    const found = form.find(item => item.question_key === question.key);
    const serverOptions = server?.questions.find(item => item.key === question.key)?.options ?? [];
    const labels = (found?.option_codes ?? [])
      .map(code => serverOptions.find(option => option.code === code)?.label ?? question.options.find(([, value]) => value === code)?.[0])
      .filter((label): label is string => !!label);
    if (labels.length) {
      answers[id] = labels;
    }
    if (id === 'reactions' && found?.text_value) {
      answers[REACTION_DETAILS_ID] = [found.text_value];
    }
  });
  return answers;
}

/** The skin goals (Skin preferences chips) that the goals picked in the questionnaire stand for, in the server's spelling. */
export const toServerCode = (id: string) => id.replace(/-/g, '_');
export const fromServerCode = (code: string) => code.replace(/_/g, '-');

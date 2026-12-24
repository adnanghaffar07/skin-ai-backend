import type { Questionnaire } from '@/clara/api/endpoints';

/** The active onboarding questionnaire, as the Clara API serves it (copied from the dev database, version 1). */
const q = (key: string, position: number, prompt: string, help: string, mode: 'single' | 'multi', required: boolean, options: [string, string][]) => ({
  key,
  position,
  prompt,
  help_text: help,
  selection_mode: mode,
  required,
  min_selections: 1,
  max_selections: mode === 'single' ? 1 : null,
  options: options.map(([code, label], i) => ({ code, label, position: i + 1 })),
});

export const QUESTIONNAIRE: Questionnaire = {
  id: '0b4c2b3d-e953-48db-a708-d8d00d74bb4e',
  key: 'onboarding',
  version: 1,
  locale: 'en',
  title: 'Onboarding',
  questions: [
    q('age_range', 1, 'What is your age range?', "Beautiful skin has no age. Let's find care for your stage of life.", 'single', true, [
      ['under_18', 'Under 18'], ['age_18_24', '18-24'], ['age_25_34', '25-34'], ['age_34_44', '35-44'], ['age_45_54', '45-54'], ['age_55_plus', '55+'],
    ]),
    q('skin_type', 2, 'How would you describe your skin?', 'Think about how your skin feels on a typical day.', 'single', false, [
      ['oily', 'Oily'], ['dry', 'Dry'], ['combination', 'Combination'], ['normal', 'Normal / Balanced'], ['not_sure', 'Not sure'],
    ]),
    q('skin_concerns', 3, 'What are your main skin concerns?', 'Choose everything that feels relevant to you.', 'multi', false, [
      ['acne_breakouts', 'Acne & breakouts'], ['dark_spots', 'Dark spots / pigmentation'], ['dryness_dehydration', 'Dryness & dehydration'], ['fine_lines', 'Fine lines & wrinkles'],
      ['redness_sensitivity', 'Redness & sensitivity'], ['uneven_texture', 'Uneven texture'], ['none_general_maintenance', 'None / General maintenance'],
    ]),
    q('sensitivity_level', 4, 'How sensitive is your skin?', 'A gentler approach starts with understanding your skin.', 'single', false, [
      ['very_sensitive', 'Very sensitive'], ['sometimes_sensitive', 'Sometimes sensitive'], ['rarely_sensitive', 'Rarely sensitive'], ['not_sure', 'Not sure'],
    ]),
    q('primary_goal', 5, 'What is your main skincare goal?', 'One intention. A routine that feels like you.', 'single', false, [
      ['reduce_breakouts', 'Reduce breakouts'], ['improve_hydration', 'Improve skin hydration'], ['improve_dark_spots', 'Improve appearance of dark spots'],
      ['reduce_fine_lines', 'Reduce appearance of fine lines'], ['build_daily_routine', 'Build a healthy daily routine'], ['maintain_current_skin', 'Maintain my current skin'],
    ]),
    q('current_routine', 6, 'What is your current skincare routine?', 'Starting fresh or refining your ritual? Both are beautiful.', 'single', false, [
      ['none', "I don't have a routine"], ['cleanser_only', 'Only cleanser or face wash'], ['cleanser_moisturizer', 'Cleanser + moisturizer'],
      ['cleanser_moisturizer_spf', 'Cleanser + moisturizer + sunscreen'], ['multi_product', 'I use multiple skincare products'],
    ]),
    q('reaction_history', 7, 'Have you experienced reactions to skincare ingredients or products?', 'Help us understand what your skin prefers to avoid.', 'single', false, [
      ['knows_ingredient', 'Yes, I know which ingredients/products'], ['unknown_cause', "Yes, but I'm not sure what caused it"], ['no_known_reactions', 'No known reactions'], ['not_sure', 'Not sure'],
    ]),
    q('monthly_budget', 8, 'How much would you like to spend on skincare per month?', 'Thoughtful skincare, at a budget that feels right.', 'single', false, [
      ['under_20', 'Under $20'], ['20_50', '$20–$50'], ['50_100', '$50-$100'], ['100_plus', '$100+'], ['no_budget', 'No fixed budget'],
    ]),
    q('product_interests', 9, 'Which product types are you interested in?', 'Select all that apply.', 'multi', false, [
      ['cleansers', 'Cleansers'], ['moisturizers', 'Moisturizers'], ['serums', 'Serums'], ['sunscreens', 'Sunscreens'], ['exfoliants', 'Exfoliants'], ['recommend_for_me', 'Not sure — recommend for me'],
    ]),
    q('face_scan_opt_in', 10, 'Would you like an AI-assisted face scan?', 'Our AI will analyze your skin in seconds to give you personalized insights.', 'single', true, [
      ['start_scan', 'Yes, scan my skin'], ['continue_without_scan', 'Not now — continue without a photo'],
    ]),
  ],
};

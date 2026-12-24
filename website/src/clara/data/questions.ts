export type Question = {
  id: string;
  caption: string;
  title: string;
  subtitle: string;
  options: string[];
  multiple?: boolean;
  /** Must be answered before moving on. Every other question has a "Skip for now" link. */
  required?: boolean;
  /** The answer that means "none of the others": picking it clears the rest, and picking another clears it. */
  exclusiveOption?: string;
  /** Vertical offset (px) of the 359px-square hero photo inside its 179px frame. */
  heroOffset?: number;
  /** The image is the finished Figma export (shade and soft shadow included), so the app adds only the caption. */
  heroReady?: boolean;
};

export const questions: Question[] = [
  {
    id: 'age',
    caption: 'A little about you',
    title: 'What is your age range?',
    subtitle: "Beautiful skin has no age. Let's find care for your stage of life.",
    options: ['Under 18', '18-24', '25-34', '35-44', '45-54', '55+'],
    // Age decides the under-18 safeguards, so it cannot be skipped.
    required: true,
    heroOffset: -68.6,
    heroReady: true,
  },
  {
    id: 'skinType',
    caption: 'Getting to know your skin',
    title: 'How would you describe your skin?',
    subtitle: 'Think about how your skin feels on a typical day.',
    options: ['Oily', 'Dry', 'Combination', 'Normal / Balanced', 'Not sure'],
  },
  {
    id: 'concerns',
    caption: 'Let’s listen to your skin',
    title: 'What are your main skin concerns?',
    subtitle: 'Choose everything that feels relevant to you.',
    options: [
      'Acne & breakouts',
      'Dark spots / pigmentation',
      'Dryness & dehydration',
      'Fine lines & wrinkles',
      'Redness & sensitivity',
      'Uneven texture',
      'None / General maintenance',
    ],
    multiple: true,
    exclusiveOption: 'None / General maintenance',
  },
  {
    id: 'sensitivity',
    caption: 'A little extra care',
    title: 'How sensitive is your skin?',
    subtitle: 'A gentler approach starts with understanding your skin.',
    options: ['Very sensitive', 'Sometimes sensitive', 'Rarely sensitive', 'Not sure'],
  },
  {
    id: 'goal',
    caption: 'Your glow, your way',
    title: 'What is your main skincare goal?',
    subtitle: 'One intention. A routine that feels like you.',
    options: [
      'Reduce breakouts',
      'Improve skin hydration',
      'Improve appearance of dark spots',
      'Reduce appearance of fine lines',
      'Build a healthy daily routine',
      'Maintain my current skin',
    ],
  },
  {
    id: 'routine',
    caption: 'Your everyday ritual',
    title: 'What is your current skincare routine?',
    subtitle: 'Starting fresh or refining your ritual? Both are beautiful.',
    options: [
      "I don't have a routine",
      'Only cleanser or face wash',
      'Cleanser + moisturizer',
      'Cleanser + moisturizer + sunscreen',
      'I use multiple skincare products',
    ],
  },
  {
    id: 'reactions',
    caption: 'Care that feels comfortable',
    title: 'Have you experienced reactions to skincare ingredients or products?',
    subtitle: 'Help us understand what your skin prefers to avoid.',
    options: [
      'Yes, I know which ingredients/products',
      "Yes, but I'm not sure what caused it",
      'No known reactions',
      'Not sure',
    ],
  },
  {
    id: 'budget',
    caption: 'Beauty on your terms',
    title: 'How much would you like to spend on skincare per month?',
    subtitle: 'Thoughtful skincare, at a budget that feels right.',
    options: ['Under $20', '$20–$50', '$50-$100', '$100+', 'No fixed budget'],
  },
  {
    id: 'products',
    caption: 'Your shelf, your picks',
    title: 'Which product types are you interested in?',
    subtitle: 'Select all that apply.',
    options: ['Cleansers', 'Moisturizers', 'Serums', 'Sunscreens', 'Exfoliants', 'Not sure — recommend for me'],
    multiple: true,
    exclusiveOption: 'Not sure — recommend for me',
  },
];

export const TOTAL_STEPS = 10;

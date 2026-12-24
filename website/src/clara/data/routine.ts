import type { ImageSourcePropType } from 'react-native';
export type RoutinePeriod = 'morning' | 'evening';
export type ThumbName = 'cleanser' | 'serum' | 'cream';

export type RoutineStep = {
  id: string;
  period: RoutinePeriod;
  kicker: string;
  name: string;
  meta: string;
  thumb: ThumbName;
  /** The chosen product's own photo, shown instead of the generic thumbnail when there is one. */
  photo?: ImageSourcePropType;
  /** Key into `productDetails`; steps without one have no detail screen yet. */
  detail?: string;
};

export type ProductDetail = { name: string; duration: string; steps: string[]; tip: string; /** Which product photo the detail screen shows. */ photo: 'cleanser' | 'serum' | 'cream' };

/** Sample routine shown on the Routine tab until the routine API is connected. */
export const routine = {
  greeting: 'Good morning',
  dateLabel: 'Friday, 16 October',
  heroTitle: 'Your skin,\ncared for daily',
  heroSubtitle: 'A routine shaped around\nyour latest skin scan.',
  steps: [
    { id: 'm-cleanse', period: 'morning', kicker: 'Cleanse', name: 'A gentle cleanser', meta: '1 min', thumb: 'cleanser', detail: 'cleanser' },
    { id: 'm-treat', period: 'morning', kicker: 'Treat', name: 'A serum for your skin goal', meta: '2 drops', thumb: 'serum', detail: 'serum' },
    { id: 'm-nourish', period: 'morning', kicker: 'Protect', name: 'Broad-spectrum SPF 30+', meta: 'Two finger lengths', thumb: 'cream', detail: 'spf' },
    { id: 'e-cleanse', period: 'evening', kicker: 'Cleanse', name: 'A gentle cleanser', meta: '1 min', thumb: 'cleanser', detail: 'cleanser' },
    { id: 'e-moisturise', period: 'evening', kicker: 'Moisturize', name: 'A moisturizer', meta: '2 drops', thumb: 'cream', detail: 'barrier' },
  ] as RoutineStep[],
  // Nothing is ticked until the user marks it complete on the product screen.
  initiallyDone: [] as string[],
};

export const productDetails: Record<string, ProductDetail> = {
  cleanser: {
    name: 'A gentle cleanser',
    duration: '1 min',
    steps: ['Wet your face with lukewarm water', 'Massage one pump for 60 seconds', 'Rinse and pat dry'],
    tip: 'Keep water comfortably warm to protect your skin barrier.',
    photo: 'cleanser',
  },
  // Only the cleanser's "How to use" is in the delivered design. The other three use the usual directions for that kind of
  // product as placeholders, so every card opens a screen; replace them when the real copy is provided.
  serum: {
    name: 'A serum for your skin goal',
    duration: '2 min',
    steps: ['Cleanse and gently pat your face dry', 'Press 2 drops into your skin', 'Let it absorb before your next step'],
    tip: 'Patch test a new serum on your jaw first.',
    photo: 'serum',
  },
  spf: {
    name: 'Broad-spectrum SPF 30+',
    duration: '1 min',
    steps: ['Squeeze two finger lengths of SPF', 'Smooth evenly over face and neck', 'Reapply every two hours in the sun'],
    tip: 'Make SPF the last step of your morning routine.',
    photo: 'cream',
  },
  barrier: {
    name: 'A moisturizer',
    duration: '1 min',
    steps: ['Take a small amount of cream', 'Warm it between your fingertips', 'Press it gently over face and neck'],
    tip: 'Use a little more on dry areas for extra comfort.',
    photo: 'cream',
  },
};

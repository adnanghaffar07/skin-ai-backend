import { describe, expect, it } from 'vitest';
import type { AiProduct } from '../ai/ai.types.js';
import type { SavedProduct } from '../ai/product-intake.repository.js';
import { guidanceOf, cleanScan, concernsWithReading, countryForWeather, planFromAi, routineProducts, toAiRequest, wellnessForPlan } from './ai-plan.js';
import type { ProfileContext } from './recommendations.repository.js';

const profile = (over: Partial<ProfileContext> = {}): ProfileContext => ({
  submission_found: true,
  submission_completed: true,
  skin_type: 'dry',
  routine_level: 'cleanser_moisturizer',
  profile_market: 'US',
  primary_goal: 'improve_hydration',
  budget_band: '20_50',
  concerns: ['dryness_dehydration'],
  goal_codes: [],
  avoid_codes: [],
  categories: ['cleansers', 'moisturizers'],
  age_range: 'age_25_34',
  sensitivity_level: 'sometimes_sensitive',
  reaction_history: 'knows_ingredient',
  reaction_details: 'Fragrance stings',
  ...over,
});

const ai = (id: string, category = 'cleansers', reason: string | null = `Why ${id}`): AiProduct => ({
  external_id: id,
  retailer: { name: 'Target', domain: 'target.com' },
  url: `https://target.com/${id}`,
  name: id,
  brand: 'B',
  category: category as AiProduct['category'],
  price: { amount: '10.00', currency: 'USD' },
  compare_at_price: null,
  in_stock: true,
  checked_at: '2026-11-25T09:00:00.000Z',
  image_url: null,
  ingredients: ['Aqua'],
  description: null,
  how_to_use: null,
  cautions: null,
  concern_codes: [],
  reason,
  reason_codes: ['concern:dryness_dehydration'],
  routine: null,
  person_cautions: [],
  ingredient_flags: [],
  ingredient_flags_basis: null,
  wellness_tip: null,
});

const saved = (id: string, over: Partial<SavedProduct> = {}): SavedProduct => ({
  key: `target.com|${id}`,
  product_id: `p-${id}`,
  variant_id: `v-${id}`,
  name: id,
  brand: 'B',
  category_code: 'cleansers',
  amount: '10.85',
  currency_code: 'USD',
  in_stock: true,
  restriction_codes: [],
  flagged_codes: [],
  ...over,
});

describe('toAiRequest', () => {
  it("picks the weather country: the person's choice, else their connection's, else the market", () => {
    expect(countryForWeather('CA', 'PK', 'US')).toBe('CA');
    expect(countryForWeather(undefined, 'pk', 'US')).toBe('PK');
    expect(countryForWeather(null, undefined, 'US')).toBe('US');
    // Vercel's "unknown" and proxy codes are not countries.
    expect(countryForWeather(undefined, 'XX', 'US')).toBe('US');
    expect(countryForWeather(undefined, 'T1', 'US')).toBe('US');
    expect(countryForWeather(undefined, 'Pakistan', 'US')).toBe('US');
  });
  it('sends the country as environment so the AI allows for the weather and season', () => {
    expect(toAiRequest(profile(), 'US', 'USD', 'r1', null, 'PK').environment).toEqual({ country: 'PK' });
    expect(toAiRequest(profile(), 'US', 'USD', 'r1').environment).toBeNull();
  });
  it("sends the photo's problems in the AI service's words, and none when the photo was fine", () => {
    const findings = ['redness', 'shine', 'darkCircles', 'blemishes'].map(feature => ({ feature, level: 'mild', score: 40 }));
    const scan = (photo_issues: string[]) => ({ source: 'on_device' as const, captured_at: '2026-12-03T10:00:00Z', findings, photo_issues });
    expect(toAiRequest(profile(), 'US', 'USD', 'r1', scan(['eyewear', 'too-dark', 'face-turned', 'face-cut-off', 'too-bright'])).scan).toEqual({
      redness: 'mild',
      shine: 'mild',
      darkCircles: 'mild',
      blemishes: 'mild',
      photo_issues: ['eyes_covered', 'low_light', 'face_partly_hidden'],
    });
    expect(toAiRequest(profile(), 'US', 'USD', 'r1', scan([])).scan).not.toHaveProperty('photo_issues');
  });
  it('sends answers as codes and nothing that identifies the person', () => {
    const request = toAiRequest(profile(), 'US', 'USD', 'r1');
    expect(request.profile).toEqual({
      age_range: 'age_25_34',
      skin_type: 'dry',
      concerns: ['dryness_dehydration'],
      sensitivity_level: 'sometimes_sensitive',
      primary_goal: 'improve_hydration',
      goal_codes: [],
      current_routine: 'cleanser_moisturizer',
      reaction_history: 'knows_ingredient',
      reaction_details: 'Fragrance stings',
      avoid_codes: [],
      monthly_budget: '20_50',
      product_interests: ['cleansers', 'moisturizers'],
      owned_products: [],
    });
    expect(request.limits.categories).toEqual(['cleansers', 'moisturizers']);
    expect(JSON.stringify(request)).not.toMatch(/user|email|birth|name/i);
  });

  it('sends the skincare shelf as owned_products, at most 60', () => {
    const shelf = Array.from({ length: 65 }, (_, i) => ({ name: `Cleanser ${i}`, brand: i ? null : 'CeraVe', category: i ? null : 'cleansers' }));
    const request = toAiRequest(profile({ owned_products: shelf }), 'US', 'USD', 'r1');
    expect(request.profile.owned_products).toHaveLength(60);
    expect(request.profile.owned_products?.[0]).toEqual({ name: 'Cleanser 0', brand: 'CeraVe', category: 'cleansers' });
  });
});

describe('planFromAi', () => {
  it('keeps the AI order, Clara prices and the AI reasons', () => {
    const plan = planFromAi([ai('a'), ai('b', 'moisturizers')], [saved('a'), saved('b', { category_code: 'moisturizers' })], profile());
    expect(plan.products.map((p) => [p.id, p.rank, p.amount, p.explanation])).toEqual([
      ['p-a', 1, 10.85, 'Why a'],
      ['p-b', 2, 10.85, 'Why b'],
    ]);
    expect(plan.products[0].reason_codes).toEqual(['source:ai', 'concern:dryness_dehydration']);
    expect(plan.limitations).toEqual([]);
  });

  it('removes what Clara must not show, whatever the AI says', () => {
    const found = [ai('stock'), ai('avoid'), ai('unknown'), ai('ok', 'moisturizers')];
    const rows = [
      saved('stock', { in_stock: false }),
      saved('avoid', { restriction_codes: ['fragrance'] }),
      saved('unknown', { restriction_codes: null }),
      saved('ok', { category_code: 'moisturizers' }),
    ];
    const plan = planFromAi(found, rows, profile({ avoid_codes: ['fragrance'] }));
    expect(plan.products.map((p) => p.id)).toEqual(['p-ok']);
    expect(plan.limitations).toEqual(['avoided_ingredient_removed', 'ingredient_data_missing', 'no_product_for_cleansers', 'out_of_stock_removed']);
  });

  it('shows a product with unknown ingredients when nothing is avoided', () => {
    const plan = planFromAi([ai('unknown')], [saved('unknown', { restriction_codes: null })], profile({ categories: ['cleansers'] }));
    expect(plan.products).toHaveLength(1);
  });

  it('holds back retinoids for under-18s', () => {
    const plan = planFromAi([ai('r')], [saved('r', { restriction_codes: ['retinol'] })], profile({ age_range: 'under_18', categories: ['cleansers'] }));
    expect(plan.products).toEqual([]);
    expect(plan.limitations).toContain('under_18_active_removed');
  });

  it('removes a product flagged with an avoided ingredient even when its full list is unknown', () => {
    const plan = planFromAi(
      [ai('flagged'), ai('ok', 'moisturizers')],
      [saved('flagged', { restriction_codes: null, flagged_codes: ['fragrance'] }), saved('ok', { category_code: 'moisturizers' })],
      profile({ avoid_codes: ['fragrance'] }),
    );
    expect(plan.products.map((p) => p.id)).toEqual(['p-ok']);
    expect(plan.limitations).toContain('avoided_ingredient_removed');
    expect(plan.limitations).not.toContain('ingredient_data_missing');
  });

  it('holds back a product flagged with retinol for under-18s, and shows flags in what it contains', () => {
    const minor = planFromAi([ai('r')], [saved('r', { restriction_codes: null, flagged_codes: ['retinol'] })], profile({ age_range: 'under_18', categories: ['cleansers'] }));
    expect(minor.products).toEqual([]);
    const adult = planFromAi([ai('r')], [saved('r', { restriction_codes: ['fragrance'], flagged_codes: ['retinol'] })], profile({ categories: ['cleansers'] }));
    expect(adult.products[0].restriction_codes).toEqual(['fragrance', 'retinol']);
  });

  it('builds the routine from the first pick of each category', () => {
    const plan = planFromAi([ai('a'), ai('b'), ai('c', 'moisturizers')], [saved('a'), saved('b'), saved('c', { category_code: 'moisturizers' })], profile());
    expect(routineProducts(plan.products).map((p) => p.id)).toEqual(['p-a', 'p-c']);
  });
});

describe('planFromAi with a monthly budget', () => {
  it('builds the routine within budget and keeps the AI best picks above it', () => {
    const found = [ai('c-best'), ai('c-cheap'), ai('m-best', 'moisturizers'), ai('m-cheap', 'moisturizers')];
    const rows = [
      saved('c-best', { amount: '32.55' }),
      saved('c-cheap', { amount: '10.85' }),
      saved('m-best', { category_code: 'moisturizers', amount: '43.40' }),
      saved('m-cheap', { category_code: 'moisturizers', amount: '16.28' }),
    ];
    const plan = planFromAi(found, rows, profile({ budget_band: '20_50' }));
    expect(plan.budget_ceiling).toBe(50);
    expect(routineProducts(plan.products).map((p) => p.id)).toEqual(['p-c-best', 'p-m-cheap']);
    // Other picks priced within the monthly budget follow the routine; the $43.40 moisturiser fits on its own.
    expect(plan.products.map((p) => p.id)).toEqual(['p-c-best', 'p-m-cheap', 'p-c-cheap', 'p-m-best']);
    expect(plan.best.map((p) => p.id)).toEqual(['p-c-best', 'p-m-best']);
  });
});

describe('cleanScan', () => {
  const now = new Date('2026-11-21T10:00:00Z');
  const sent = {
    source: 'on_device',
    captured_at: '2026-11-21T09:10:00Z',
    findings: [
      { feature: 'redness', level: 'moderate', score: 62.4 },
      { feature: 'redness', level: 'high', score: 90 },
      { feature: 'shine', level: 'none', score: 250 },
      { feature: 'acne', level: 'high', score: 50 },
      { feature: 'blemishes', level: 'unavailable' },
    ],
    photo_issues: ['face-turned', 'face-turned', 'DROP TABLE'],
    photo: 'data:image/jpeg;base64,...',
  };

  it('keeps the known findings once each, rounds and caps scores, and drops anything else', () => {
    expect(cleanScan(sent, now)).toEqual({
      source: 'on_device',
      captured_at: '2026-11-21T09:10:00.000Z',
      findings: [
        { feature: 'redness', level: 'moderate', score: 62 },
        { feature: 'shine', level: 'none', score: 100 },
      ],
      photo_issues: ['face-turned'],
    });
  });

  it('is null without usable findings, a valid date, or with a date in the future', () => {
    expect(cleanScan(undefined, now)).toBeNull();
    expect(cleanScan({ ...sent, findings: [] }, now)).toBeNull();
    expect(cleanScan({ ...sent, captured_at: 'yesterday' }, now)).toBeNull();
    expect(cleanScan({ ...sent, captured_at: '2026-11-22T10:00:00Z' }, now)).toBeNull();
  });

  it('goes into the AI request as one level per feature (v1.1) when all four were read', () => {
    const full = cleanScan(
      {
        captured_at: '2026-11-21T09:10:00Z',
        findings: [
          { feature: 'redness', level: 'none', score: 3 },
          { feature: 'shine', level: 'mild', score: 30 },
          { feature: 'darkCircles', level: 'none', score: 5 },
          { feature: 'blemishes', level: 'moderate', score: 55 },
        ],
      },
      now,
    );
    expect(toAiRequest(profile(), 'US', 'USD', 'r1', full).scan).toEqual({
      redness: 'none',
      shine: 'mild',
      darkCircles: 'none',
      blemishes: 'moderate',
    });
    // Two of four read: sent as one front frame with just those two, never "none" for the others, so the scan still
    // counts (it used to be dropped, and the AI said "No photo was analysed").
    const partial = toAiRequest(profile(), 'US', 'USD', 'r1', cleanScan(sent, now)).scan as { frames: Record<string, unknown>[] };
    expect(partial.frames).toHaveLength(1);
    expect(partial.frames[0]).toMatchObject({ angle: 'front', redness: 'moderate', shine: 'none' });
    expect(partial.frames[0]).not.toHaveProperty('darkCircles');
    expect(partial.frames[0]).not.toHaveProperty('blemishes');
    expect(toAiRequest(profile(), 'US', 'USD', 'r1').scan).toBeNull();
    expect(toAiRequest(profile(), 'US', 'USD', 'r1').schema_version).toBe('1.1');
  });

  it('sends a continuous scan as its frames, each in the AI service\'s words (AI layer, Dec 2026)', () => {
    const level = (feature: string, value: string) => ({ feature, level: value, score: 10 });
    const continuous = cleanScan(
      {
        captured_at: '2026-11-21T09:10:00Z',
        findings: [level('redness', 'mild'), level('shine', 'none'), level('darkCircles', 'none'), level('blemishes', 'mild')],
        photo_issues: [],
        frames: [
          { angle: 'front', findings: [level('redness', 'mild'), level('shine', 'none'), level('darkCircles', 'none'), level('blemishes', 'mild')], photo_issues: [] },
          { angle: 'left', findings: [level('redness', 'moderate')], photo_issues: ['too-dark'] },
          { angle: 'sideways', findings: [level('redness', 'high')], photo_issues: [] },
          { angle: 'right', findings: [], photo_issues: [] },
        ],
      },
      now,
    );
    expect(continuous?.frames?.map(frame => frame.angle)).toEqual(['front', 'left']);
    expect(toAiRequest(profile(), 'US', 'USD', 'r1', continuous).scan).toEqual({
      frames: [
        { angle: 'front', redness: 'mild', shine: 'none', darkCircles: 'none', blemishes: 'mild' },
        { angle: 'left', redness: 'moderate', photo_issues: ['low_light'] },
      ],
    });
  });

  it('keeps at most 8 frames', () => {
    const frame = { angle: 'front', findings: [{ feature: 'redness', level: 'none', score: 1 }], photo_issues: [] };
    const many = cleanScan({ captured_at: '2026-11-21T09:10:00Z', findings: frame.findings, frames: Array(12).fill(frame) }, now);
    expect(many?.frames).toHaveLength(8);
  });
});

describe('guidanceOf', () => {
  it('passes the AI routine advice through with the product caution before the personal ones', () => {
    expect(guidanceOf({ ...ai('x'), routine: { periods: ['evening'], frequency: '2_3_per_week' }, cautions: 'Use SPF.', person_cautions: ['Contains fragrance.'] })).toEqual({
      periods: ['evening'],
      frequency: '2_3_per_week',
      cautions: ['Use SPF.', 'Contains fragrance.'],
    });
  });
  it('is null when the AI gave no advice', () => {
    expect(guidanceOf(ai('x'))).toBeNull();
  });
});

describe('wellnessForPlan', () => {
  it('turns the AI product ids into the plan\'s own product ids and drops products the plan does not show', () => {
    const found = [ai('a'), ai('gone'), ai('b', 'moisturizers')];
    const rows = [saved('a'), saved('gone', { in_stock: false }), saved('b', { category_code: 'moisturizers' })];
    const plan = planFromAi(found, rows, profile());
    const wellness = wellnessForPlan(
      { intro: 'I', reminder: 'R', notes: [{ concern_code: 'redness_sensitivity', level: 'mild', source: 'photo', note: 'N', habit: 'H', product_external_ids: ['b', 'gone', 'missing', 'a'] }], suggestions: [{ topic: 'goal', title: 'T', text: 'X', product_external_ids: ['a', 'gone'] }] },
      found,
      rows,
      plan,
    );
    expect(wellness).toEqual({
      intro: 'I',
      reminder: 'R',
      notes: [{ concern_code: 'redness_sensitivity', level: 'mild', source: 'photo', note: 'N', habit: 'H', product_ids: ['p-b', 'p-a'] }],
      suggestions: [{ topic: 'goal', title: 'T', text: 'X', product_ids: ['p-a'] }],
    });
    expect(wellnessForPlan(null, found, rows, plan)).toBeNull();
  });

  it('keeps a product wellness tip in its guidance', () => {
    expect(guidanceOf({ ...ai('a'), wellness_tip: 'Helps support comfort.' })).toEqual({ periods: [], frequency: null, cautions: [], wellness_tip: 'Helps support comfort.' });
  });
});

describe('concernsWithReading', () => {
  it('keeps dark circles from an earlier photo, so the AI can still pick an eye cream', () => {
    const reading = {
      scan_results: [
        { code: 'dark_circles', level: 'moderate', confidence: 'medium' },
        { code: 'comedones', level: 'mild', confidence: 'high' },
        { code: 'dark_spots', level: 'none', confidence: 'high' },
      ],
    } as unknown as Parameters<typeof concernsWithReading>[1];
    expect(concernsWithReading(['dryness_dehydration'], reading)).toEqual(['dryness_dehydration', 'dark_circles', 'acne_breakouts']);
  });
});

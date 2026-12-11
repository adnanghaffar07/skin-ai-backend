import { describe, expect, it } from 'vitest';
import { parseAiResponse } from './ai-response.js';
import { restrictionCodesFor, restrictionCodesForAll } from './ingredient-restrictions.js';

const now = new Date('2026-11-25T10:00:00Z');

const item = (over: Record<string, unknown> = {}) => ({
  external_id: 'A-1',
  retailer: { name: 'Target', domain: 'www.Target.com' },
  url: 'https://www.target.com/p/a-1',
  name: 'Hydrating Cleanser',
  brand: 'CeraVe',
  category: 'cleansers',
  price: { amount: '15.99', currency: 'USD' },
  compare_at_price: null,
  in_stock: true,
  checked_at: '2026-11-25T09:00:00Z',
  image_url: 'https://img.example.com/a.jpg',
  ingredients: ['Aqua', 'Glycerin'],
  reason: 'Made for dry skin.',
  reason_codes: ['concern:dryness_dehydration'],
  ...over,
});

const body = (products: unknown[], over: Record<string, unknown> = {}) => ({ schema_version: '1.0', model_version: 'm1', confidence: 'high', summary: 'S', limitations: ['L'], products, ...over });

describe('parseAiResponse', () => {
  it('keeps analysis.wellness notes and each product\'s wellness tip, as sent', () => {
    const wellness = {
      intro: 'Winter weather can be tricky.',
      notes: [
        { concern_code: 'redness_sensitivity', level: 'mild', source: 'photo', note: 'The scan noticed mild redness.', habit: 'Keep indoor air humid.', product_external_ids: ['A-1', 'A-1', 'B-2', 'C-3', 'D-4'] },
        { concern_code: 'redness_sensitivity', level: 'high', note: 'Duplicate code is dropped.' },
        { concern_code: 'Bad Code', level: 'mild', note: 'x' },
        { concern_code: 'acne_breakouts', level: 'severe', note: 'Unknown level is dropped.' },
        { concern_code: 'dryness_dehydration', level: 'moderate', note: 'You said your skin feels tight.' },
      ],
      suggestions: [
        { topic: 'goal', title: 'For a more even-looking tone', text: 'Daily sunscreen supports an even look.', product_external_ids: ['A-1', 'A-1'] },
        { topic: 'Bad Topic', title: 'Sleep', text: 'Aim for regular sleep.' },
        { topic: 'sleep', title: 'Sleep', text: 'Duplicate title is dropped.' },
        { topic: 'diet', title: '', text: 'No title is dropped.' },
      ],
      reminder: 'Results vary.',
    };
    const { response } = parseAiResponse(body([item({ wellness_tip: 'Helps support comfort.' })], { schema_version: '1.1', analysis: { wellness } }), 'USD', now);
    expect(response.products[0].wellness_tip).toBe('Helps support comfort.');
    expect(response.wellness).toEqual({
      intro: 'Winter weather can be tricky.',
      reminder: 'Results vary.',
      notes: [
        { concern_code: 'redness_sensitivity', level: 'mild', source: 'photo', note: 'The scan noticed mild redness.', habit: 'Keep indoor air humid.', product_external_ids: ['A-1', 'B-2', 'C-3'] },
        { concern_code: 'dryness_dehydration', level: 'moderate', source: 'questionnaire', note: 'You said your skin feels tight.', habit: null, product_external_ids: [] },
      ],
      suggestions: [
        { topic: 'goal', title: 'For a more even-looking tone', text: 'Daily sunscreen supports an even look.', product_external_ids: ['A-1'] },
        { topic: 'general', title: 'Sleep', text: 'Aim for regular sleep.', product_external_ids: [] },
      ],
    });
  });

  it('has no wellness without usable notes, and adds the reminder when it is missing', () => {
    expect(parseAiResponse(body([item()]), 'USD', now).response.wellness).toBeNull();
    expect(parseAiResponse(body([item()], { analysis: { wellness: { notes: [] } } }), 'USD', now).response.wellness).toBeNull();
    const { response } = parseAiResponse(body([item()], { analysis: { wellness: { notes: [{ concern_code: 'shine_oiliness', level: 'high', note: 'N' }] } } }), 'USD', now);
    expect(response.wellness?.reminder).toMatch(/not medical advice/);
    expect(response.products[0].wellness_tip).toBeNull();
    // Suggestions alone are enough.
    const only = parseAiResponse(body([item()], { analysis: { wellness: { suggestions: [{ topic: 'sleep', title: 'Sleep', text: 'Rest well.' }] } } }), 'USD', now);
    expect(only.response.wellness?.suggestions).toHaveLength(1);
    expect(only.response.wellness?.notes).toEqual([]);
  });

  it('accepts eye care products from the AI (category eye_care)', () => {
    const { response, dropped } = parseAiResponse(body([item({ category: 'eye_care' })]), 'USD', now);
    expect(dropped).toEqual([]);
    expect(response.products[0].category).toBe('eye_care');
  });

  it('keeps the AI service\'s own photo problems (analysis.photo_issues), once each, codes only', () => {
    const { response } = parseAiResponse(
      body([item()], { analysis: { photo_issues: ['heavy_filter_or_makeup', 'blurry', 'blurry', 'Not A Code', 42], limitations: ['Makeup hides your skin.'] } }),
      'USD',
      now,
    );
    expect(response.photo_issues).toEqual(['heavy_filter_or_makeup', 'blurry']);
    expect(response.limitations).toContain('Makeup hides your skin.');
    expect(parseAiResponse(body([item()]), 'USD', now).response.photo_issues).toEqual([]);
  });

  it('keeps what the scan assessed (analysis.scan_results), checked, and nothing when no scan was used', () => {
    const { response } = parseAiResponse(
      body([item()], {
        analysis: {
          scan_results: [
            { code: 'redness_sensitivity', level: 'mild', confidence: 'medium' },
            { code: 'dark_circles', level: 'unknown', confidence: 'low' },
            { code: 'redness_sensitivity', level: 'high' },
            { code: 'Bad Code', level: 'mild' },
            { code: 'oiliness', level: 'severe' },
            { code: 'dark_spots', level: 'none', confidence: 'certain' },
          ],
        },
      }),
      'USD',
      now,
    );
    expect(response.scan_results).toEqual([
      { code: 'redness_sensitivity', level: 'mild', confidence: 'medium' },
      { code: 'dark_circles', level: 'unknown', confidence: 'low' },
      { code: 'dark_spots', level: 'none', confidence: null },
    ]);
    expect(parseAiResponse(body([item()]), 'USD', now).response.scan_results).toEqual([]);
  });

  it('keeps a product that follows the contract, normalised', () => {
    const { response, dropped } = parseAiResponse(body([item()]), 'USD', now);
    expect(dropped).toEqual([]);
    expect(response).toMatchObject({ schema_version: '1.0', model_version: 'm1', confidence: 'high', summary: 'S', limitations: ['L'] });
    expect(response.products[0]).toMatchObject({
      external_id: 'A-1',
      retailer: { name: 'Target', domain: 'target.com' },
      price: { amount: '15.99', currency: 'USD' },
      checked_at: '2026-11-25T09:00:00.000Z',
      ingredients: ['Aqua', 'Glycerin'],
    });
  });

  it.each([
    ['a plain-http link', { url: 'http://target.com/p' }, 'url must be https'],
    ['another currency', { price: { amount: '10.00', currency: 'EUR' } }, 'price missing or not in USD'],
    ['a made-up category', { category: 'masks' }, 'unknown category masks'],
    ['a stale price', { checked_at: '2026-11-23T09:00:00Z' }, 'price is stale'],
    ['a future check time', { checked_at: '2026-11-26T09:00:00Z' }, 'checked_at is in the future'],
    ['a negative price', { price: { amount: '-1', currency: 'USD' } }, 'price missing or not in USD'],
    ['no stock flag', { in_stock: undefined }, 'missing in_stock'],
    ['no store', { retailer: { name: 'X', domain: 'not a domain' } }, 'missing or invalid retailer'],
  ])('drops a product with %s', (_label, over, reason) => {
    const { response, dropped } = parseAiResponse(body([item(over)]), 'USD', now);
    expect(response.products).toEqual([]);
    expect(dropped).toEqual([{ index: 0, external_id: 'A-1', reason }]);
  });

  it('reads routine advice, personal cautions and the safety flag (contract 4b, 4c)', () => {
    const { response } = parseAiResponse(
      body([item({ routine: { periods: ['evening', 'noon'], frequency: '2_3_per_week' }, person_cautions: ['Contains fragrance.'] })], {
        safety: { refer_to_professional: true, reason: 'You described swelling after a product.' },
      }),
      'USD',
      now,
    );
    expect(response.products[0]).toMatchObject({ routine: { periods: ['evening'], frequency: '2_3_per_week' }, person_cautions: ['Contains fragrance.'] });
    expect(response.safety).toEqual({ refer_to_professional: true, reason: 'You described swelling after a product.' });
  });

  it('treats missing or unclear safety and routine fields as none', () => {
    const { response } = parseAiResponse(body([item({ routine: { periods: [], frequency: 'hourly' } })], { safety: { refer_to_professional: 'yes' } }), 'USD', now);
    expect(response.products[0].routine).toBeNull();
    expect(response.safety).toEqual({ refer_to_professional: false, reason: null });
  });

  it('keeps out-of-stock products, and reads can_add_to_cart: false as out of stock (AI service doc, Dec 2026)', () => {
    const { response, dropped } = parseAiResponse(
      body([item({ external_id: 'A-1', in_stock: false, can_add_to_cart: false }), item({ external_id: 'A-2', in_stock: true, can_add_to_cart: false }), item({ external_id: 'A-3', can_add_to_cart: true })]),
      'USD',
      now,
    );
    expect(dropped).toEqual([]);
    expect(response.products.map((p) => [p.external_id, p.in_stock])).toEqual([['A-1', false], ['A-2', false], ['A-3', true]]);
  });

  it('drops the second copy of the same store product', () => {
    const { response, dropped } = parseAiResponse(body([item(), item({ name: 'Copy' })]), 'USD', now);
    expect(response.products).toHaveLength(1);
    expect(dropped[0].reason).toBe('duplicate');
  });

  it('treats an empty ingredient list as unknown, and drops a non-https image', () => {
    const { response } = parseAiResponse(body([item({ ingredients: [], image_url: 'http://x.com/a.jpg' })]), 'USD', now);
    expect(response.products[0].ingredients).toBeNull();
    expect(response.products[0].image_url).toBeNull();
  });

  it('reads ingredient flags and their basis (contract 1.1), ignoring unknown flags', () => {
    const { response } = parseAiResponse(
      body([item({ ingredient_flags: ['fragrance', 'essential_oil', 'glitter'], ingredient_flags_basis: 'name_and_description' })]),
      'USD',
      now,
    );
    expect(response.products[0]).toMatchObject({ ingredient_flags: ['fragrance', 'essential_oil'], ingredient_flags_basis: 'name_and_description' });
    const older = parseAiResponse(body([item()]), 'USD', now).response.products[0];
    expect(older).toMatchObject({ ingredient_flags: [], ingredient_flags_basis: null });
  });

  it('treats an ingredient list made of text fragments as unknown (QA B-06)', () => {
    const junk = ['"', '"formula"', '"makeup"', '"fragrance"', '"amount"]'];
    expect(parseAiResponse(body([item({ ingredients: junk })]), 'USD', now).response.products[0].ingredients).toBeNull();
    const real = ['Water (Aqua/Eau)', 'Glycerin', 'Zinc PCA'];
    expect(parseAiResponse(body([item({ ingredients: real })]), 'USD', now).response.products[0].ingredients).toEqual(real);
  });

  it('drops a store heading stuck to an ingredient', () => {
    const raw = ['Ingredients Water (Aqua/Eau)', 'Glycerin', 'Inactive Ingredients: Zinc PCA', 'Ingredients:'];
    expect(parseAiResponse(body([item({ ingredients: raw })]), 'USD', now).response.products[0].ingredients).toEqual([
      'Water (Aqua/Eau)',
      'Glycerin',
      'Zinc PCA',
    ]);
  });

  it('accepts a numeric price', () => {
    const { response } = parseAiResponse(body([item({ price: { amount: 100, currency: 'USD' } })]), 'USD', now);
    expect(response.products[0].price.amount).toBe('100.00');
  });

  it('reads the summary and limits from analysis (v1.1)', () => {
    const { response } = parseAiResponse(
      body([], { schema_version: '1.1', summary: undefined, limitations: ['Prices checked today.'], analysis: { summary: 'Dry, uneven tone.', limitations: ['No photo.'] } }),
      'USD',
    );
    expect(response).toMatchObject({ schema_version: '1.1', summary: 'Dry, uneven tone.', limitations: ['Prices checked today.', 'No photo.'] });
  });

  it('assumes low confidence when none is given', () => {
    expect(parseAiResponse(body([], { confidence: 'certain' }), 'USD', now).response.confidence).toBe('low');
  });

  it('rejects a response that is not usable at all', () => {
    expect(() => parseAiResponse('nope', 'USD', now)).toThrow(/not a JSON object/);
    expect(() => parseAiResponse(body([], { schema_version: '2.0' }), 'USD', now)).toThrow(/schema_version/);
    expect(() => parseAiResponse({ schema_version: '1.0', products: {} }, 'USD', now)).toThrow(/products/);
  });
});

describe('restrictionCodesFor', () => {
  it('finds fragrance, retinoids and essential oils by name', () => {
    expect(restrictionCodesFor('Parfum (Fragrance)')).toEqual(['fragrance']);
    expect(restrictionCodesFor('Retinyl Palmitate')).toEqual(['retinol']);
    expect(restrictionCodesFor('Lavandula Angustifolia (Lavender) Oil')).toEqual(['essential_oils']);
    expect(restrictionCodesFor('Melaleuca Alternifolia (Tea Tree) Leaf Oil')).toEqual(['essential_oils']);
  });

  it('leaves ordinary ingredients and retinol alternatives alone', () => {
    expect(restrictionCodesFor('Glycerin')).toEqual([]);
    expect(restrictionCodesFor('Bakuchiol')).toEqual([]);
    expect(restrictionCodesForAll(['Aqua', 'Parfum', 'Retinol', 'Parfum'])).toEqual(['fragrance', 'retinol']);
  });
});

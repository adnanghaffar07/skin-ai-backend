import type { AlertsService } from '../alerts/alerts.js';
import type { ObjectStorage } from '../storage/object-storage.js';
import { describe, expect, it, vi } from 'vitest';
import { AiServiceError, type AiRecommender, type AiResult } from '../ai/ai-recommender.js';
import type { AiProduct } from '../ai/ai.types.js';
import type { ProductIntakeRepository, SavedProduct } from '../ai/product-intake.repository.js';
import type { UsersService } from '../users/users.service.js';
import type { RecommendationsRepository } from './recommendations.repository.js';
import { budgetSummary, RecommendationsService } from './recommendations.service.js';

const user = { id: 'u1', email: null, displayName: null };
const body = { submission_id: '00000000-0000-0000-0000-000000000001' };
const profile = (over: Record<string, unknown> = {}) => ({
  submission_found: true,
  submission_completed: true,
  skin_type: 'dry',
  routine_level: 'cleanser_moisturizer',
  profile_market: 'US',
  primary_goal: null,
  budget_band: null,
  concerns: [],
  goal_codes: [],
  avoid_codes: [],
  categories: [],
  age_range: null,
  sensitivity_level: null,
  reaction_history: null,
  reaction_details: null,
  ...over,
});

function build(repo: Record<string, unknown>, ai: AiRecommender | null = null, intake: Partial<ProductIntakeRepository> | null = null, storage: unknown = null, alerts: unknown = null) {
  const users = { getMe: vi.fn().mockResolvedValue({}) };
  return new RecommendationsService(
    users as unknown as UsersService,
    {
      findByIdempotencyKey: vi.fn().mockResolvedValue(null),
      items: vi.fn().mockResolvedValue([]),
      ...repo,
    } as unknown as RecommendationsRepository,
    ai,
    intake as ProductIntakeRepository | null,
    850,
    storage as ObjectStorage | null,
    alerts as AlertsService | null,
  );
}

describe('RecommendationsService.create', () => {
  it('requires an Idempotency-Key of at most 64 characters', async () => {
    const service = build({});
    await expect(service.create(user, undefined, body)).rejects.toMatchObject({ status: 400 });
    await expect(service.create(user, 'k'.repeat(65), body)).rejects.toMatchObject({ status: 400 });
  });

  it('answers 404 when the submission is not this user\'s or does not exist', async () => {
    const service = build({ loadProfile: vi.fn().mockResolvedValue(profile({ submission_found: false, submission_completed: false })) });
    await expect(service.create(user, 'key', body)).rejects.toMatchObject({ status: 404 });
  });

  it('answers 422 when the submission exists but is not completed', async () => {
    const service = build({ loadProfile: vi.fn().mockResolvedValue(profile({ submission_completed: false })) });
    await expect(service.create(user, 'key', body)).rejects.toMatchObject({ status: 422 });
  });

  it('answers 422 when there is no market from the body or the profile', async () => {
    const service = build({ loadProfile: vi.fn().mockResolvedValue(profile({ profile_market: null })) });
    await expect(service.create(user, 'key', body)).rejects.toMatchObject({ status: 422 });
  });

  it('returns the first recommendation again for the same key without building another', async () => {
    const set = { id: 's1', basis: 'self_reported', rule_version: 'v', limitations: [] };
    const loadProfile = vi.fn();
    const service = build({ findByIdempotencyKey: vi.fn().mockResolvedValue(set), loadProfile });
    const result = await service.create(user, 'key', body);
    expect(result.id).toBe('s1');
    expect(loadProfile).not.toHaveBeenCalled();
  });
});

describe('RecommendationsService.create with the AI service', () => {
  const set = { id: 's1', basis: 'ai_assisted', rule_version: 'ai:m1', limitations: [], summary: 'S' };
  const candidate = { id: 'rule-1', variant_id: 'rv', name: 'Rule Cleanser', brand: 'B', category_code: 'cleansers', currency_code: 'USD', amount: 9, text: 'dry skin', ingredient_count: 1, restriction_codes: [] };
  const found = (id: string): AiProduct => ({
    external_id: id, retailer: { name: 'Target', domain: 'target.com' }, url: `https://target.com/${id}`, name: id, brand: 'B',
    category: 'cleansers', price: { amount: '100.00', currency: 'USD' }, compare_at_price: null, in_stock: true,
    checked_at: new Date().toISOString(), image_url: null, ingredients: ['Aqua'], description: null, how_to_use: null,
    cautions: null, concern_codes: [], reason: 'Gentle for dry skin.', reason_codes: [], routine: null, person_cautions: [],
    ingredient_flags: [], ingredient_flags_basis: null, wellness_tip: null,
  });
  const savedRow = (id: string, over: Partial<SavedProduct> = {}): SavedProduct => ({
    key: `target.com|${id}`, product_id: `p-${id}`, variant_id: `v-${id}`, name: id, brand: 'B', category_code: 'cleansers',
    amount: '108.50', currency_code: 'USD', in_stock: true, restriction_codes: [], flagged_codes: [], ...over,
  });
  const result = (products: AiProduct[]): AiResult => ({
    response: { schema_version: '1.0', model_version: 'm1', confidence: 'medium', summary: 'S', limitations: ['From AI'], products, safety: { refer_to_professional: false, reason: null }, scan_results: [], photo_issues: [], wellness: null },
    dropped: [],
    latencyMs: 12,
  });
  const ai = (recommend: AiRecommender['recommend']): AiRecommender => ({ provider: 'http', recommend }) as AiRecommender;

  function setup(recommend: AiRecommender['recommend'], savedRows: SavedProduct[]) {
    const repo = {
      loadProfile: vi.fn().mockResolvedValue(profile()),
      candidates: vi.fn().mockResolvedValue([candidate]),
      save: vi.fn().mockResolvedValue(set),
      recordAiRun: vi.fn().mockResolvedValue(undefined),
    };
    const intake = { save: vi.fn().mockResolvedValue(savedRows) };
    return { repo, intake, service: build(repo, ai(recommend), intake) };
  }

  it('saves the AI picks at Clara prices, with the reasons, and records the run', async () => {
    const { repo, intake, service } = setup(vi.fn().mockResolvedValue(result([found('a')])), [savedRow('a')]);
    const response = await service.create(user, 'key', body);
    expect(intake.save).toHaveBeenCalledWith([found('a')].map((p) => ({ ...p, checked_at: expect.any(String) })), 'US', 850, 'ai');
    const saved = repo.save.mock.calls[0][0];
    expect(saved).toMatchObject({ basis: 'ai_assisted', ruleVersion: 'ai:m1', summary: 'S' });
    expect(saved.plan.products[0]).toMatchObject({ id: 'p-a', amount: 108.5, explanation: 'Gentle for dry skin.' });
    expect(saved.plan.limitations).toContain('From AI');
    expect(saved.steps[0]).toMatchObject({ period: 'morning', product_id: 'p-a', step_type: 'cleanse' });
    expect(repo.candidates).not.toHaveBeenCalled();
    expect(repo.recordAiRun).toHaveBeenCalledWith(expect.objectContaining({ status: 'succeeded', setId: 's1', kept: 1, returned: 1, errorCode: null }));
    expect(response).toMatchObject({ summary: 'S', explanation_status: 'ai' });
  });

  it('falls back to Clara rules when the AI service fails', async () => {
    const { repo, service } = setup(vi.fn().mockRejectedValue(new AiServiceError('AI_UNREACHABLE', 'down')), []);
    await service.create(user, 'key', body);
    const saved = repo.save.mock.calls[0][0];
    expect(saved).toMatchObject({ basis: 'self_reported', summary: null });
    expect(saved.plan.products[0].id).toBe('rule-1');
    expect(saved.plan.limitations).toContain('ai_unavailable');
    expect(repo.recordAiRun).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed', errorCode: 'AI_UNREACHABLE' }));
  });

  it('falls back when nothing the AI found can be shown', async () => {
    const { repo, service } = setup(vi.fn().mockResolvedValue(result([found('a')])), [savedRow('a', { in_stock: false })]);
    await service.create(user, 'key', body);
    const saved = repo.save.mock.calls[0][0];
    expect(saved.basis).toBe('self_reported');
    expect(saved.plan.limitations).toContain('ai_no_usable_products');
    expect(repo.recordAiRun).toHaveBeenCalledWith(expect.objectContaining({ status: 'succeeded', kept: 0 }));
  });

  it('keeps the doctor advice, photo findings and reasons when the AI sends no products', async () => {
    const answer = result([]);
    answer.response = {
      ...answer.response,
      safety: { refer_to_professional: true, reason: 'Please see a doctor.' },
      scan_results: [{ code: 'redness_sensitivity', level: 'high', confidence: 'high' }],
      photo_issues: ['low_light'],
    };
    const { repo, service } = setup(vi.fn().mockResolvedValue(answer), []);
    await service.create(user, 'key', body);
    const saved = repo.save.mock.calls[0][0];
    expect(saved).toMatchObject({
      basis: 'self_reported',
      safety: { refer_to_professional: true, reason: 'Please see a doctor.' },
      scanResults: [{ code: 'redness_sensitivity', level: 'high' }],
      photoIssues: ['low_light'],
    });
    expect(saved.plan.products[0].id).toBe('rule-1');
    expect(saved.plan.limitations).toEqual(expect.arrayContaining(['ai_no_usable_products', 'From AI']));
  });

  it('still answers when the run cannot be recorded', async () => {
    const { repo, service } = setup(vi.fn().mockResolvedValue(result([found('a')])), [savedRow('a')]);
    repo.recordAiRun.mockRejectedValue(new Error('db down'));
    await expect(service.create(user, 'key', body)).resolves.toMatchObject({ id: 's1' });
  });

  it('uses Clara rules only when no AI service is configured', async () => {
    const repo = { loadProfile: vi.fn().mockResolvedValue(profile()), candidates: vi.fn().mockResolvedValue([candidate]), save: vi.fn().mockResolvedValue({ ...set, basis: 'self_reported' }), recordAiRun: vi.fn() };
    await build(repo).create(user, 'key', body);
    expect(repo.save.mock.calls[0][0]).toMatchObject({ basis: 'self_reported' });
    expect(repo.recordAiRun).not.toHaveBeenCalled();
  });

  describe('with the face photo for the AI to read', () => {
    const key = `analysis/${user.id}/11111111-1111-4111-8111-111111111111.jpg`;
    const scanBody = (photoKey: string) => ({
      ...body,
      scan: { captured_at: new Date().toISOString(), findings: [{ feature: 'redness', level: 'mild', score: 30 }], photo_key: photoKey },
    });
    const storage = () => ({
      head: vi.fn().mockResolvedValue({ contentType: 'image/jpeg', byteSize: 10 }),
      createSignedDownload: vi.fn().mockResolvedValue('https://signed/photo'),
      delete: vi.fn().mockResolvedValue(undefined),
    });
    const withStorage = (recommend: AiRecommender['recommend'], store: ReturnType<typeof storage>) => {
      const { repo, intake } = setup(recommend, [savedRow('a')]);
      return { repo, service: build(repo, ai(recommend), intake, store) };
    };

    it('sends a 10-minute link to the photo and deletes the photo afterwards', async () => {
      const recommend = vi.fn().mockResolvedValue(result([found('a')]));
      const store = storage();
      await withStorage(recommend, store).service.create(user, 'key', scanBody(key));
      expect(store.createSignedDownload).toHaveBeenCalledWith(key, 600);
      expect(recommend.mock.calls[0][0].scan).toMatchObject({ image_url: 'https://signed/photo' });
      expect(JSON.stringify(recommend.mock.calls[0][0])).not.toContain('photo_key');
      expect(store.delete).toHaveBeenCalledWith(key);
    });

    it("ignores a key that is not this person's analysis photo", async () => {
      const recommend = vi.fn().mockResolvedValue(result([found('a')]));
      const store = storage();
      await withStorage(recommend, store).service.create(user, 'key', scanBody('analysis/someone-else/11111111-1111-4111-8111-111111111111.jpg'));
      expect(store.createSignedDownload).not.toHaveBeenCalled();
      expect(recommend.mock.calls[0][0].scan).not.toHaveProperty('image_url');
      expect(store.delete).not.toHaveBeenCalled();
    });

    it('retries without the photo when the AI cannot use it, and still deletes it', async () => {
      const recommend = vi.fn().mockRejectedValueOnce(new AiServiceError('AI_BAD_RESPONSE', 'image')).mockResolvedValue(result([found('a')]));
      const store = storage();
      const { repo, service } = withStorage(recommend, store);
      await service.create(user, 'key', scanBody(key));
      expect(recommend).toHaveBeenCalledTimes(2);
      expect(recommend.mock.calls[1][0].scan).not.toHaveProperty('image_url');
      expect(repo.save.mock.calls[0][0]).toMatchObject({ basis: 'ai_assisted' });
      expect(store.delete).toHaveBeenCalledWith(key);
    });
  });

  describe('a live-camera scan with its photo', () => {
    const key = `analysis/${user.id}/11111111-1111-4111-8111-111111111111.jpg`;
    const findings = ['redness', 'shine', 'darkCircles', 'blemishes'].map(feature => ({ feature, level: 'mild', score: 30 }));
    const scan = { captured_at: new Date().toISOString(), findings, frames: ['front', 'left'].map(angle => ({ angle, findings, photo_issues: [] })), photo_key: key };
    const answer = (over: Record<string, unknown>) => {
      const r = result([found('a')]);
      return { ...r, response: { ...r.response, ...over } };
    };
    const photo = answer({ scan_results: [{ code: 'fine_lines', level: 'mild', confidence: 'high' }] });
    const unread = answer({ limitations: ['The photo could not be used, so this is based on your answers only.'], scan_results: [] });
    const phone = answer({ scan_results: [{ code: 'redness_sensitivity', level: 'mild', confidence: 'medium' }] });
    const run = async (recommend: ReturnType<typeof vi.fn>) => {
      const { repo, intake } = setup(recommend as unknown as AiRecommender['recommend'], [savedRow('a')]);
      const store = { head: vi.fn().mockResolvedValue({}), createSignedDownload: vi.fn().mockResolvedValue('https://signed/photo'), delete: vi.fn().mockResolvedValue(undefined) };
      const aiScan = vi.fn().mockResolvedValue(undefined);
      await build(repo, ai(recommend as unknown as AiRecommender['recommend']), intake, store, { aiScan }).create(user, 'key', { ...body, scan });
      expect(store.delete).toHaveBeenCalledWith(key);
      return { aiScan, saved: repo.save.mock.calls[0][0].scanResults.map((r: { code: string }) => r.code) };
    };

    it('sends the photo alone, because the AI ignores a photo next to frames', async () => {
      const recommend = vi.fn().mockResolvedValue(photo);
      const { aiScan, saved } = await run(recommend);
      expect(recommend).toHaveBeenCalledTimes(1);
      expect(recommend.mock.calls[0][0].scan).toEqual({ image_url: 'https://signed/photo' });
      expect(saved).toEqual(['fine_lines']);
      expect(aiScan).toHaveBeenCalledWith('read', undefined);
    });

    it("uses the phone's readings when the AI could not read the photo, and still alerts", async () => {
      const recommend = vi.fn().mockResolvedValueOnce(unread).mockResolvedValue(phone);
      const { aiScan, saved } = await run(recommend);
      expect(recommend.mock.calls[1][0].scan.frames).toHaveLength(2);
      expect(recommend.mock.calls[1][0].scan).not.toHaveProperty('image_url');
      expect(saved).toEqual(['redness_sensitivity']);
      expect(aiScan).toHaveBeenCalledWith('photo_unread', undefined);
    });

    it('keeps the first answer when the second try fails', async () => {
      const recommend = vi.fn().mockResolvedValueOnce(unread).mockRejectedValue(new AiServiceError('AI_HTTP_503', 'down'));
      const { aiScan, saved } = await run(recommend);
      expect(saved).toEqual([]);
      expect(aiScan).toHaveBeenCalledWith('photo_unread', undefined);
    });
  });

  describe('the alert when the AI stops reading photos', () => {
    const key = `analysis/${user.id}/11111111-1111-4111-8111-111111111111.jpg`;
    const scan = { captured_at: new Date().toISOString(), findings: [{ feature: 'redness', level: 'mild', score: 30 }] };
    const answer = (over: Record<string, unknown>) => {
      const r = result([found('a')]);
      return { ...r, response: { ...r.response, ...over } };
    };
    const run = async (recommend: AiRecommender['recommend'], sent: Record<string, unknown> = { ...scan, photo_key: key }, aiScan = vi.fn().mockResolvedValue(undefined)) => {
      const { repo, intake } = setup(recommend, [savedRow('a')]);
      const store = { head: vi.fn().mockResolvedValue({}), createSignedDownload: vi.fn().mockResolvedValue('https://signed/photo'), delete: vi.fn().mockResolvedValue(undefined) };
      await build(repo, ai(recommend), intake, store, { aiScan }).create(user, 'key', { ...body, scan: sent });
      return aiScan;
    };
    const unread = { limitations: ['The photo could not be used, so this is based on your answers only.'], scan_results: [] };

    it('reports a photo the AI answered without reading', async () => {
      expect(await run(vi.fn().mockResolvedValue(answer(unread)))).toHaveBeenCalledWith('photo_unread', undefined);
    });

    it('reports a photo that only worked when it was left out', async () => {
      const recommend = vi.fn().mockRejectedValueOnce(new AiServiceError('AI_BAD_RESPONSE', 'image')).mockResolvedValue(answer({}));
      expect(await run(recommend)).toHaveBeenCalledWith('photo_unread', undefined);
    });

    it('reports an AI service that does not answer', async () => {
      expect(await run(vi.fn().mockRejectedValue(new AiServiceError('AI_HTTP_503', 'down')))).toHaveBeenCalledWith('ai_failed', 'AI_HTTP_503');
    });

    it('reports a photo that was read, so the count starts again', async () => {
      const recommend = vi.fn().mockResolvedValue(answer({ scan_results: [{ code: 'fine_lines', level: 'none', confidence: 'high' }] }));
      expect(await run(recommend)).toHaveBeenCalledWith('read', undefined);
    });

    it('says nothing without a photo, or when the answer does not tell', async () => {
      expect(await run(vi.fn().mockResolvedValue(answer(unread)), scan)).not.toHaveBeenCalled();
      const phoneOnly = answer({ scan_results: [{ code: 'redness_sensitivity', level: 'mild', confidence: 'medium' }] });
      expect(await run(vi.fn().mockResolvedValue(phoneOnly))).not.toHaveBeenCalled();
    });

    it('still gives the plan when the alert fails', async () => {
      await expect(run(vi.fn().mockResolvedValue(answer(unread)), undefined, vi.fn().mockRejectedValue(new Error('x')))).resolves.toBeDefined();
    });
  });

  describe('built again without the photo, with its earlier reading', () => {
    const reading = {
      scan_results: [
        { code: 'comedones', level: 'moderate', confidence: 'medium' },
        { code: 'patchy_pigmentation', level: 'mild', confidence: 'medium' },
        { code: 'enlarged_pores', level: 'mild', confidence: 'medium' },
        { code: 'fine_lines', level: 'none', confidence: 'medium' },
      ],
      refer_to_professional: true,
      reason: 'Worth a professional look.',
    };
    const readingBody = (extra: Record<string, unknown> = {}) => ({
      ...body,
      scan: { captured_at: new Date().toISOString(), findings: [{ feature: 'redness', level: 'mild', score: 30 }], photo_reading: reading, ...extra },
    });

    it('keeps the findings and doctor advice, and picks products for what the photo found', async () => {
      const recommend = vi.fn().mockResolvedValue(result([found('a')]));
      const { repo, service } = setup(recommend, [savedRow('a')]);
      await service.create(user, 'key', readingBody());
      const request = recommend.mock.calls[0][0];
      expect(request.profile.concerns).toEqual(['acne_breakouts', 'dark_spots']);
      expect(JSON.stringify(request)).not.toContain('photo_reading');
      const saved = repo.save.mock.calls[0][0];
      expect(saved.scanResults.map((r: { code: string }) => r.code)).toEqual(['comedones', 'patchy_pigmentation', 'enlarged_pores', 'fine_lines']);
      expect(saved.safety).toEqual({ refer_to_professional: true, reason: 'Worth a professional look.' });
    });

    it('saves the AI\'s photo problems from a fresh photo only, never from an earlier reading', async () => {
      const withIssues = (products: AiProduct[]) => {
        const r = result(products);
        return { ...r, response: { ...r.response, photo_issues: ['heavy_filter_or_makeup'] } };
      };
      const fresh = setup(vi.fn().mockResolvedValue(withIssues([found('a')])), [savedRow('a')]);
      await fresh.service.create(user, 'key', readingBody({ photo_key: 'analysis/u1/a.jpg' }));
      expect(fresh.repo.save.mock.calls[0][0].photoIssues).toEqual(['heavy_filter_or_makeup']);
      const rebuilt = setup(vi.fn().mockResolvedValue(withIssues([found('a')])), [savedRow('a')]);
      await rebuilt.service.create(user, 'key', readingBody());
      expect(rebuilt.repo.save.mock.calls[0][0].photoIssues).toEqual([]);
    });

    it('does not pick products for a finding the AI was unsure of', async () => {
      const recommend = vi.fn().mockResolvedValue(result([found('a')]));
      const { service } = setup(recommend, [savedRow('a')]);
      const unsure = { ...reading, scan_results: [{ code: 'comedones', level: 'moderate', confidence: 'low' }, { code: 'patchy_pigmentation', level: 'mild', confidence: 'high' }] };
      await service.create(user, 'key', readingBody({ photo_reading: unsure }));
      expect(recommend.mock.calls[0][0].profile.concerns).toEqual(['dark_spots']);
    });

    it('ignores the earlier reading when the photo itself is sent', async () => {
      const recommend = vi.fn().mockResolvedValue(result([found('a')]));
      const { repo, service } = setup(recommend, [savedRow('a')]);
      await service.create(user, 'key', readingBody({ photo_key: 'analysis/u1/bad.jpg' }));
      expect(recommend.mock.calls[0][0].profile.concerns).toEqual([]);
      expect(repo.save.mock.calls[0][0].scanResults).toEqual([]);
    });
  });
});

describe('budgetSummary', () => {
  const item = (category_code: string, amount: string) => ({ product_id: category_code, variant_id: 'v', rank: 1, name: 'n', brand: 'b', category_code, currency_code: 'USD', amount, reason_codes: [], explanation: null, guidance: null, tier: 'budget' as const });

  it('totals the routine and the best routine against the ceiling', () => {
    const summary = budgetSummary('50.00', [item('cleansers', '10.85'), item('cleansers', '9.00'), item('moisturizers', '16.28')], [item('cleansers', '32.55'), item('moisturizers', '43.40')]);
    expect(summary).toEqual({ ceiling: '50.00', currency_code: 'USD', routine_total: '27.13', best_total: '75.95', within_budget: true, best_exceeds_budget: true });
  });

  it('never marks anything above budget when there is no budget', () => {
    expect(budgetSummary(null, [item('cleansers', '80.00')], [item('cleansers', '80.00')])).toMatchObject({ within_budget: true, best_exceeds_budget: false });
  });
});

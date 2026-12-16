import { describe, expect, it, vi } from 'vitest';
import { HttpAiRecommender, parseProductChecks } from './ai-recommender.js';
import { identifiersOf, slugify, suitableFor } from './product-intake.repository.js';
import { StubAiRecommender } from './stub-ai-recommender.js';
import type { AiRecommendRequest } from './ai.types.js';

const request: AiRecommendRequest = {
  schema_version: '1.0',
  request_id: 'req-1',
  market: 'US',
  currency: 'USD',
  profile: {
    age_range: 'age_25_34',
    skin_type: 'dry',
    concerns: ['dryness_dehydration'],
    sensitivity_level: null,
    primary_goal: null,
    goal_codes: [],
    current_routine: null,
    reaction_history: null,
    reaction_details: null,
    avoid_codes: [],
    monthly_budget: null,
    product_interests: [],
  },
  scan: null,
  environment: null,
  limits: { max_products: 8, categories: ['cleansers', 'serums', 'moisturizers', 'sunscreens'] },
};

const okBody = {
  schema_version: '1.0',
  model_version: 'm1',
  confidence: 'medium',
  products: [
    {
      external_id: 'A-1',
      retailer: { name: 'Target', domain: 'target.com' },
      url: 'https://target.com/p/a-1',
      name: 'Cleanser',
      brand: 'Brand',
      category: 'cleansers',
      price: { amount: '10.00', currency: 'USD' },
      in_stock: true,
      checked_at: new Date().toISOString(),
    },
  ],
};

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('HttpAiRecommender', () => {
  it('posts the request with the key and parses the answer', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, okBody));
    const ai = new HttpAiRecommender('https://ai.example.com/', 'secret', 1000, fetchMock);
    const result = await ai.recommend(request);
    expect(result.response.products.map((p) => p.external_id)).toEqual(['A-1']);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://ai.example.com/v1/recommendations');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer secret', 'X-Request-Id': 'req-1' });
    expect(JSON.parse(init.body)).toEqual(request);
  });

  it('retries once after a server error', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json(503, {})).mockResolvedValueOnce(json(200, okBody));
    const ai = new HttpAiRecommender('https://ai.example.com', 'k', 1000, fetchMock);
    await expect(ai.recommend(request)).resolves.toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries a failed store search (502 UPSTREAM_SEARCH_FAILED) once, after 2.5 s, with the same request_id', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json(502, { code: 'UPSTREAM_SEARCH_FAILED' })).mockResolvedValueOnce(json(200, okBody));
    const sleep = vi.fn(async () => {});
    const ai = new HttpAiRecommender('https://ai.example.com', 'k', 1000, fetchMock, { sleep });
    await expect(ai.recommend(request)).resolves.toBeTruthy();
    expect(sleep).toHaveBeenCalledWith(2500);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).request_id)).toEqual(['req-1', 'req-1']);
  });

  it('gives up after the one retry of a failed store search, and does not retry other 502s', async () => {
    const search = vi.fn().mockResolvedValue(json(502, { code: 'UPSTREAM_SEARCH_FAILED' }));
    const ai = new HttpAiRecommender('https://ai.example.com', 'k', 1000, search, { sleep: async () => {} });
    await expect(ai.recommend(request)).rejects.toMatchObject({ code: 'AI_HTTP_502' });
    expect(search).toHaveBeenCalledTimes(2);
    const other = vi.fn().mockResolvedValue(json(502, { code: 'NO_PRODUCTS' }));
    const ai2 = new HttpAiRecommender('https://ai.example.com', 'k', 1000, other, { sleep: async () => {} });
    await expect(ai2.recommend(request)).rejects.toMatchObject({ code: 'AI_HTTP_502' });
    expect(other).toHaveBeenCalledTimes(1);
  });

  it('waits for Retry-After on 429 (at most 10 s), then retries once', async () => {
    const limited = new Response('{}', { status: 429, headers: { 'Retry-After': '3' } });
    const fetchMock = vi.fn().mockResolvedValueOnce(limited).mockResolvedValueOnce(json(200, okBody));
    const sleep = vi.fn(async () => {});
    const ai = new HttpAiRecommender('https://ai.example.com', 'k', 1000, fetchMock, { sleep });
    await expect(ai.recommend(request)).resolves.toBeTruthy();
    expect(sleep).toHaveBeenCalledWith(3000);
    const long = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 429, headers: { 'Retry-After': '120' } })).mockResolvedValueOnce(json(200, okBody));
    const sleep2 = vi.fn(async () => {});
    await new HttpAiRecommender('https://ai.example.com', 'k', 1000, long, { sleep: sleep2 }).recommend(request);
    expect(sleep2).toHaveBeenCalledWith(10000);
  });

  it('skips a retry that would keep the person waiting past the budget', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 429, headers: { 'Retry-After': '5' } }));
    const ai = new HttpAiRecommender('https://ai.example.com', 'k', 1000, fetchMock, { sleep: async () => {}, retryBudgetMs: 1000 });
    await expect(ai.recommend(request)).rejects.toMatchObject({ code: 'AI_HTTP_429' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps at most maxInFlight plan requests at the service, and lets the rest wait their turn', async () => {
    const pending: Array<(r: Response) => void> = [];
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => pending.push(resolve)));
    const ai = new HttpAiRecommender('https://ai.example.com', 'k', 60000, fetchMock, { maxInFlight: 2 });
    const calls = ['a', 'b', 'c'].map((id) => ai.recommend({ ...request, request_id: id }));
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    pending.shift()!(json(200, okBody));
    await calls[0];
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    pending.splice(0).forEach((resolve) => resolve(json(200, okBody)));
    await Promise.all(calls);
  });

  it('answers AI_BUSY when a request waits too long for a place', async () => {
    const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
    const ai = new HttpAiRecommender('https://ai.example.com', 'k', 60000, fetchMock, { maxInFlight: 1, queueWaitMs: 10 });
    void ai.recommend({ ...request, request_id: 'first' }).catch(() => {});
    await expect(ai.recommend({ ...request, request_id: 'second' })).rejects.toMatchObject({ code: 'AI_BUSY' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends a repeat of a request that is still running only once', async () => {
    let finish!: (r: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (finish = resolve)));
    const ai = new HttpAiRecommender('https://ai.example.com', 'k', 60000, fetchMock);
    const first = ai.recommend(request);
    const repeat = ai.recommend(request);
    await new Promise((r) => setTimeout(r, 0));
    finish(json(200, okBody));
    expect(await repeat).toBe(await first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not retry a refused key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(401, { code: 'UNAUTHORIZED' }));
    const ai = new HttpAiRecommender('https://ai.example.com', 'k', 1000, fetchMock);
    await expect(ai.recommend(request)).rejects.toMatchObject({ code: 'AI_HTTP_401' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports an unreachable service', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('aborted'));
    const ai = new HttpAiRecommender('https://ai.example.com', 'k', 1000, fetchMock);
    await expect(ai.recommend(request)).rejects.toMatchObject({ code: 'AI_UNREACHABLE' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports an answer that breaks the contract', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { schema_version: '9.0', products: [] }));
    const ai = new HttpAiRecommender('https://ai.example.com', 'k', 1000, fetchMock);
    await expect(ai.recommend(request)).rejects.toMatchObject({ code: 'AI_BAD_RESPONSE' });
  });

  it('reports a body that is not JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('<html>', { status: 200 }));
    const ai = new HttpAiRecommender('https://ai.example.com', 'k', 1000, fetchMock);
    await expect(ai.recommend(request)).rejects.toMatchObject({ code: 'AI_BAD_JSON' });
  });
});

describe('HttpAiRecommender.checkProducts (contract 1.1)', () => {
  const check = (external_id: string, over: Record<string, unknown> = {}) => ({
    external_id, status: 'ok', price: { amount: '14.00', currency: 'USD' }, in_stock: true, url: `https://s.com/${external_id}`, ...over,
  });

  it('posts the ids with the key, 50 at a time', async () => {
    const ids = Array.from({ length: 51 }, (_, i) => `id${i}`);
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const sent = JSON.parse(init.body as string) as { external_ids: string[] };
      return json(200, { items: sent.external_ids.map((id) => check(id)) });
    });
    const ai = new HttpAiRecommender('https://ai.example.com', 'secret', 1000, fetchMock as unknown as typeof fetch);
    const items = await ai.checkProducts(ids, 'US');
    expect(items).toHaveLength(51);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://ai.example.com/v1/product-check');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer secret' });
    expect(JSON.parse(init.body as string)).toMatchObject({ market: 'US', external_ids: ids.slice(0, 50) });
  });

  it('reports a failed check so the caller can decide', async () => {
    const ai = new HttpAiRecommender('https://ai.example.com', 'secret', 1000, vi.fn().mockResolvedValue(json(502, {})));
    await expect(ai.checkProducts(['a'], 'US')).rejects.toMatchObject({ code: 'AI_HTTP_502' });
  });

  it('treats an ok item without a usable price, or an unknown status, as not found', () => {
    expect(parseProductChecks({ items: [check('a'), check('b', { price: null }), check('c', { status: 'weird' }), { status: 'ok' }] })).toEqual([
      { external_id: 'a', status: 'ok', price: { amount: '14.00', currency: 'USD' }, in_stock: true, url: 'https://s.com/a' },
      { external_id: 'b', status: 'not_found', price: null, in_stock: false, url: 'https://s.com/b' },
      { external_id: 'c', status: 'not_found', price: { amount: '14.00', currency: 'USD' }, in_stock: false, url: 'https://s.com/c' },
    ]);
  });

  it('the stand-in cannot check, so it says so', async () => {
    expect(await new StubAiRecommender().checkProducts(['a'], 'US')).toBeNull();
  });
});

describe('StubAiRecommender', () => {
  it('answers in the contract shape with clearly marked test products', async () => {
    const result = await new StubAiRecommender().recommend(request);
    expect(result.dropped).toEqual([]);
    expect(result.response.products.length).toBeGreaterThan(0);
    for (const product of result.response.products) {
      expect(product.retailer.domain).toBe('example.com');
      expect(product.name).toMatch(/\(test\)$/);
      expect(request.limits.categories).toContain(product.category);
    }
    // The dry-skin cleanser comes before the acne one for a dry-skin profile.
    expect(result.response.products[0].external_id).toBe('TEST-CL-01');
  });
});

describe('product identifiers', () => {
  it('are the same for the same store product, and differ between stores', () => {
    const a = identifiersOf({ retailer: { name: 'T', domain: 'target.com' }, external_id: '1' });
    expect(identifiersOf({ retailer: { name: 'Target', domain: 'target.com' }, external_id: '1' })).toEqual(a);
    expect(identifiersOf({ retailer: { name: 'W', domain: 'walmart.com' }, external_id: '1' })).not.toEqual(a);
    expect(a.slug.length).toBeLessThanOrEqual(120);
    expect(a.sku.length).toBeLessThanOrEqual(64);
  });

  it('slugify keeps letters and digits only', () => {
    expect(slugify('La Roche-Posay™ Toleriane', 120)).toBe('la-roche-posay-toleriane');
    expect(slugify('***', 10)).toBe('item');
  });

  it('describes concerns in words the rule-based ranking recognises', () => {
    expect(suitableFor(['dryness_dehydration', 'unknown'])).toBe('Suitable for dry, dehydrated skin.');
    expect(suitableFor([])).toBeNull();
  });
});

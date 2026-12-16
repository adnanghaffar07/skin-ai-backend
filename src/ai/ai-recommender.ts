import { Logger } from '@nestjs/common';
import { AiResponseError, parseAiResponse } from './ai-response.js';
import { randomUUID } from 'node:crypto';
import type { AiProductCheck, AiRecommendRequest, AiRecommendResponse, DroppedProduct } from './ai.types.js';

export type AiProvider = 'http' | 'stub';

export interface AiResult {
  response: AiRecommendResponse;
  dropped: DroppedProduct[];
  latencyMs: number;
}

/** Why a call to the AI service failed, as a short code for logs and the run record. */
export class AiServiceError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AiServiceError';
  }
}

/** Something that turns a profile into product picks. Bound in AiModule to the real service, the stand-in, or nothing. */
export abstract class AiRecommender {
  abstract readonly provider: AiProvider;
  abstract recommend(request: AiRecommendRequest): Promise<AiResult>;
  /** Live price and stock for products it returned earlier; null when this recommender cannot check. */
  checkProducts(_externalIds: string[], _market: string): Promise<AiProductCheck[] | null> {
    return Promise.resolve(null);
  }
}

/** The product-check answer, kept to well-formed items. Unknown statuses count as not found. */
export function parseProductChecks(body: unknown): AiProductCheck[] {
  const items = (body as { items?: unknown })?.items;
  if (!Array.isArray(items)) {
    throw new AiServiceError('AI_BAD_RESPONSE', 'The product check had no items.');
  }
  return items.flatMap((raw): AiProductCheck[] => {
    const item = raw as Record<string, unknown>;
    if (typeof item?.external_id !== 'string' || !item.external_id) {
      return [];
    }
    const price = item.price as { amount?: unknown; currency?: unknown } | null | undefined;
    const amount = typeof price?.amount === 'string' && /^\d+(\.\d{1,2})?$/.test(price.amount) ? price.amount : null;
    const currency = typeof price?.currency === 'string' ? price.currency.toUpperCase() : null;
    const said = item.status === 'ok' || item.status === 'out_of_stock' ? item.status : 'not_found';
    // A product the store says is fine but without a usable price cannot be charged.
    const status = said === 'ok' && !(amount && currency) ? 'not_found' : said;
    return [
      {
        external_id: item.external_id,
        status,
        price: amount && currency ? { amount, currency } : null,
        in_stock: status === 'ok' && item.in_stock !== false,
        url: typeof item.url === 'string' && item.url.startsWith('https://') ? item.url : null,
      },
    ];
  });
}

/** How Clara paces its calls to the AI service. Every field has a default that follows the service's own advice. */
export interface AiCallLimits {
  /** Plan requests one server instance sends at once (the service asks for 10 or fewer). */
  maxInFlight?: number;
  /** How long a plan request may wait for a free place before Clara uses its own picks. */
  queueWaitMs?: number;
  /** A retry is skipped when the person would already have waited this long. */
  retryBudgetMs?: number;
  /** For tests. */
  sleep?: (ms: number) => Promise<void>;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Calls the AI developer's service over HTTPS (docs/AI_SERVICE_CONTRACT.md). */
export class HttpAiRecommender extends AiRecommender {
  readonly provider = 'http' as const;
  private readonly logger = new Logger('AiService');

  /** Plan requests this server instance has sent to the service and not had back yet. */
  private inFlight = 0;
  /** Plan requests waiting for one of those places, oldest first. */
  private readonly queue: Array<() => void> = [];
  /** Plan requests already on their way, by request_id: a repeat while the first runs waits for it instead. */
  private readonly running = new Map<string, Promise<AiResult>>();

  constructor(
    private readonly baseUrl: string,
    private readonly key: string,
    private readonly timeoutMs: number,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly limits: AiCallLimits = {},
  ) {
    super();
  }

  /**
   * Asks the service for a plan, following its rules (docs/AI_SERVICE_CONTRACT.md, "How Clara should call it"): at most
   * a few requests in flight at once, one retry with the SAME request_id (so the service answers it only once), and a
   * retry only when one can help.
   */
  async recommend(request: AiRecommendRequest): Promise<AiResult> {
    const same = this.running.get(request.request_id);
    if (same) {
      return same;
    }
    const call = this.withPlace(() => this.recommendOnce(request)).finally(() => this.running.delete(request.request_id));
    this.running.set(request.request_id, call);
    return call;
  }

  private async recommendOnce(request: AiRecommendRequest): Promise<AiResult> {
    const started = Date.now();
    let response = await this.send(request);
    const wait = await this.retryWait(response, Date.now() - started);
    if (wait !== null) {
      if (wait > 0) {
        await (this.limits.sleep ?? sleep)(wait);
      }
      response = await this.send(request);
    }
    if (response === null) {
      throw new AiServiceError('AI_UNREACHABLE', 'The AI service did not answer in time.');
    }
    if (!response.ok) {
      throw new AiServiceError(`AI_HTTP_${response.status}`, `The AI service answered ${response.status}.`);
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new AiServiceError('AI_BAD_JSON', 'The AI service did not answer with JSON.');
    }
    try {
      const parsed = parseAiResponse(body, request.currency);
      if (parsed.dropped.length) {
        // Ids and reasons only: no profile data is logged.
        this.logger.warn(`${request.request_id}: dropped ${parsed.dropped.length} product(s): ${JSON.stringify(parsed.dropped)}`);
      }
      return { ...parsed, latencyMs: Date.now() - started };
    } catch (error) {
      if (error instanceof AiResponseError) {
        throw new AiServiceError('AI_BAD_RESPONSE', error.message);
      }
      throw error;
    }
  }

  /** POST /v1/product-check (contract 1.1): live price and stock, at most 50 ids per call, never cached by the service. */
  async checkProducts(externalIds: string[], market: string): Promise<AiProductCheck[]> {
    const results: AiProductCheck[] = [];
    for (let start = 0; start < externalIds.length; start += 50) {
      let response: Response;
      try {
        response = await this.fetchImpl(`${this.baseUrl.replace(/\/+$/, '')}/v1/product-check`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ request_id: randomUUID(), market, external_ids: externalIds.slice(start, start + 50) }),
          signal: AbortSignal.timeout(Math.min(this.timeoutMs, 15000)),
          redirect: 'error',
        });
      } catch {
        throw new AiServiceError('AI_UNREACHABLE', 'The product check did not answer in time.');
      }
      if (!response.ok) {
        throw new AiServiceError(`AI_HTTP_${response.status}`, `The product check answered ${response.status}.`);
      }
      results.push(...parseProductChecks(await response.json().catch(() => null)));
    }
    return results;
  }

  /**
   * How long to wait before the one retry, or null for no retry. A retry helps when the connection failed quickly, the
   * service was briefly unavailable (503/504), it asked us to slow down (429, after its Retry-After) or a store search
   * failed (502 UPSTREAM_SEARCH_FAILED, after 2.5 s). Other errors fall back to Clara's own picks straight away, and so
   * does any retry that would keep the person waiting past the time budget.
   */
  private async retryWait(response: Response | null, elapsedMs: number): Promise<number | null> {
    let wait: number | null = null;
    if (response === null) {
      wait = elapsedMs < 5000 ? 0 : null;
    } else if (response.status === 503 || response.status === 504) {
      wait = 0;
    } else if (response.status === 429) {
      const seconds = Number(response.headers.get('Retry-After'));
      wait = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 10) * 1000 : 2000;
    } else if (response.status === 502) {
      const body = (await response.clone().json().catch(() => null)) as { code?: unknown } | null;
      wait = body?.code === 'UPSTREAM_SEARCH_FAILED' ? 2500 : null;
    }
    const budget = this.limits.retryBudgetMs ?? 35000;
    return wait !== null && elapsedMs + wait <= budget ? wait : null;
  }

  /** Runs `work` once one of the service's places is free (at most `maxInFlight` at once); gives up after `queueWaitMs`. */
  private async withPlace<T>(work: () => Promise<T>): Promise<T> {
    const max = this.limits.maxInFlight ?? 10;
    if (this.inFlight < max) {
      this.inFlight += 1;
    } else {
      let release!: () => void;
      const turn = new Promise<void>((resolve) => (release = resolve));
      this.queue.push(release);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const tooLong = new Promise<'busy'>((resolve) => (timer = setTimeout(() => resolve('busy'), this.limits.queueWaitMs ?? 20000)));
      const outcome = await Promise.race([turn.then(() => 'turn' as const), tooLong]);
      clearTimeout(timer);
      if (outcome === 'busy') {
        const index = this.queue.indexOf(release);
        if (index >= 0) {
          this.queue.splice(index, 1);
          throw new AiServiceError('AI_BUSY', 'Too many plan requests are waiting for the AI service.');
        }
        // The place was handed over at the same moment: use it.
      }
      // A place handed over keeps the count as it was (see `finally`).
    }
    try {
      return await work();
    } finally {
      const next = this.queue.shift();
      if (next) {
        next();
      } else {
        this.inFlight -= 1;
      }
    }
  }

  /** The response, or null when the service could not be reached or timed out. */
  private async send(request: AiRecommendRequest): Promise<Response | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      return await this.fetchImpl(`${this.baseUrl.replace(/\/+$/, '')}/v1/recommendations`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.key}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Request-Id': request.request_id,
        },
        body: JSON.stringify(request),
        signal: controller.signal,
        redirect: 'error',
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { AiRecommender, AiServiceError } from '../ai/ai-recommender.js';
import { MARKUP_BP } from '../ai/ai.module.js';
import { ObjectStorage } from '../storage/object-storage.js';
import { isAnalysisKey } from '../scans/scan-rules.js';

/** How long the AI service may read the face photo (contract: a signed link valid for 10 minutes). */
const PHOTO_LINK_SECONDS = 600;
import { AlertsService } from '../alerts/alerts.js';
import { ProductIntakeRepository } from '../ai/product-intake.repository.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ErrorCode } from '../common/filters/error-codes.js';
import { ApiException } from '../common/http/api.exception.js';
import { UsersService } from '../users/users.service.js';
import type {
  CreateRecommendationDto,
  RecommendationDto,
} from './dto/recommendation.dto.js';
import type { AiScan, AiScanResult } from '../ai/ai.types.js';
import { cleanScan, concernsWithReading, countryForWeather, photoWasRead, planFromAi, routineProducts, toAiRequest, wellnessForPlan, type PlanWellness } from './ai-plan.js';
import { buildPlan, RULE_VERSION, type RankedProduct } from './ranking.js';
import {
  RecommendationsRepository,
  type AiRunRecord,
  type ItemRow,
  type ProfileContext,
  type SetRow,
} from './recommendations.repository.js';
import {
  buildRoutineSteps,
  EVENING_TITLE,
  MORNING_TITLE,
} from './routine-template.js';

const sumCents = (items: ItemRow[]) => items.reduce((sum, item) => sum + Math.round(Number(item.amount) * 100), 0);
const firstPerCategory = (items: ItemRow[]) => items.filter((item, index) => items.findIndex((other) => other.category_code === item.category_code) === index);

/**
 * What the plan costs per month against the person's budget: the routine (first pick of each category) within budget,
 * and the best routine regardless of price.
 */
export function budgetSummary(ceiling: string | null, inBudget: ItemRow[], best: ItemRow[]) {
  const routine = sumCents(firstPerCategory(inBudget));
  const bestRoutine = sumCents(best);
  return {
    ceiling,
    currency_code: inBudget[0]?.currency_code ?? best[0]?.currency_code ?? null,
    routine_total: (routine / 100).toFixed(2),
    best_total: (bestRoutine / 100).toFixed(2),
    within_budget: ceiling === null || routine <= Math.round(Number(ceiling) * 100),
    best_exceeds_budget: ceiling !== null && bestRoutine > Math.round(Number(ceiling) * 100),
  };
}

/** The currency the AI service is asked to price in, per market. A market not listed here uses Clara's own rules. */
const MARKET_CURRENCY: Record<string, string> = { US: 'USD' };

type PlanProduct = RankedProduct & { explanation?: string | null; guidance?: { periods: string[]; frequency: string | null; cautions: string[]; wellness_tip?: string | null } | null };

interface BuiltPlan {
  basis: 'self_reported' | 'ai_assisted';
  ruleVersion: string;
  summary: string | null;
  safety?: { refer_to_professional: boolean; reason: string | null } | null;
  scanResults?: AiScanResult[];
  photoIssues?: string[];
  wellness?: PlanWellness | null;
  plan: { products: PlanProduct[]; best: PlanProduct[]; budget_ceiling: number | null; limitations: string[] };
  /** For the team's alert: whether the AI read the photo it was sent, or did not answer at all. Left out when unknown. */
  aiScan?: 'read' | 'photo_unread' | 'ai_failed';
  /** Present when the AI service was called. */
  run?: Omit<AiRunRecord, 'userId' | 'submissionId' | 'setId'>;
}

/** The plan is asked for again without the photo only when the first answer came back within this time. */
const PHOTO_RETRY_WITHIN_MS = 15000;

/** The longest a plan waits for the team's alert to be recorded and emailed. */
const ALERT_WAIT_MS = 3000;

function withinMs(work: Promise<void>, ms: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<void>(resolve => {
    timer = setTimeout(resolve, ms);
  });
  return Promise.race([work.catch(() => undefined), timeout]).finally(() => clearTimeout(timer));
}

@Injectable()
export class RecommendationsService {
  private readonly logger = new Logger(RecommendationsService.name);

  constructor(
    private readonly users: UsersService,
    private readonly repo: RecommendationsRepository,
    @Optional() @Inject(AiRecommender) private readonly ai: AiRecommender | null = null,
    // Named explicitly: with the type "ProductIntakeRepository | null" Nest cannot tell what to inject, and @Optional
    // then quietly passes nothing, which turned the AI off for every plan.
    @Optional() @Inject(ProductIntakeRepository) private readonly intake: ProductIntakeRepository | null = null,
    @Optional() @Inject(MARKUP_BP) private readonly markupBp: number = 850,
    @Optional() @Inject(ObjectStorage) private readonly storage: ObjectStorage | null = null,
    @Optional() @Inject(AlertsService) private readonly alerts: AlertsService | null = null,
  ) {}

  /**
   * A 10-minute link to the face photo the app uploaded for the AI to read (scan.photo_key), or null when there is none,
   * it is not this person's, or it was never uploaded. The photo is deleted after the plan is built (see create).
   */
  private async photoLink(userId: string, key: string | undefined): Promise<string | null> {
    if (!this.storage || !isAnalysisKey(userId, key)) {
      return null;
    }
    try {
      return (await this.storage.head(key)) ? await this.storage.createSignedDownload(key, PHOTO_LINK_SECONDS) : null;
    } catch (error) {
      this.logger.warn(`Scan photo link failed: ${String(error)}`);
      return null;
    }
  }

  async create(
    user: AuthenticatedUser,
    idempotencyKey: string | undefined,
    body: CreateRecommendationDto,
    /** The country of the person's internet connection (Vercel's x-vercel-ip-country), when known. */
    connectionCountry?: string,
  ): Promise<RecommendationDto> {
    if (!idempotencyKey || idempotencyKey.length > 64) {
      throw new ApiException(
        400,
        ErrorCode.VALIDATION_ERROR,
        'Idempotency-Key header is required (max 64 characters).',
      );
    }
    await this.users.getMe(user);
    const existing = await this.repo.findByIdempotencyKey(user.id, idempotencyKey);
    if (existing) {
      return this.present(existing);
    }
    const profile = await this.repo.loadProfile(user.id, body.submission_id);
    if (!profile.submission_found) {
      throw new ApiException(
        404,
        ErrorCode.NOT_FOUND,
        'Questionnaire submission not found.',
      );
    }
    if (!profile.submission_completed) {
      throw new ApiException(
        422,
        ErrorCode.ANSWERS_INCOMPLETE,
        'Onboarding must be completed before recommendations.',
      );
    }
    const market = body.market_code ?? profile.profile_market;
    if (!market) {
      throw new ApiException(
        422,
        ErrorCode.MARKET_REQUIRED,
        'Pass market_code or set a market on the profile.',
      );
    }
    // The AI allows for the weather and season where the person is: their chosen country, else their connection's, else the market.
    const scan = cleanScan(body.scan);
    const photoKey = scan?.photo_key;
    let built: BuiltPlan;
    try {
      const imageUrl = await this.photoLink(user.id, photoKey);
      built = await this.build(profile, market, scan, countryForWeather(body.country, connectionCountry, market), imageUrl);
    } finally {
      // The photo was only for this reading: it is never kept (the person's separate "keep my photos" choice uploads its own copy).
      if (this.storage && isAnalysisKey(user.id, photoKey)) {
        await this.storage.delete(photoKey).catch((error: unknown) => this.logger.warn(`Scan photo delete failed: ${String(error)}`));
      }
    }
    const saved = await this.repo.save({
      userId: user.id,
      submissionId: body.submission_id,
      market,
      idempotencyKey,
      basis: built.basis,
      ruleVersion: built.ruleVersion,
      summary: built.summary,
      safety: built.safety ?? null,
      scanResults: built.scanResults ?? null,
      photoIssues: built.photoIssues ?? [],
      wellness: built.wellness ?? null,
      plan: built.plan,
      steps: buildRoutineSteps(routineProducts(built.plan.products), profile.routine_level),
    });
    if (built.run) {
      await this.repo
        .recordAiRun({ ...built.run, userId: user.id, submissionId: body.submission_id, setId: saved?.id ?? null })
        .catch((error: unknown) => this.logger.warn(`AI run could not be recorded: ${String(error)}`));
    }
    if (built.aiScan && this.alerts) {
      await withinMs(this.alerts.aiScan(built.aiScan, built.run?.errorCode ?? undefined), ALERT_WAIT_MS);
    }
    const set =
      saved ?? (await this.repo.findByIdempotencyKey(user.id, idempotencyKey));
    if (!set) {
      throw new ApiException(409, ErrorCode.CONFLICT, 'Retry the request.');
    }
    return this.present(set);
  }

  /**
   * The AI service's picks when it is configured and answers with something usable; otherwise Clara's own rules over
   * the products already saved, with a limitation saying why.
   */
  private async build(profile: ProfileContext, market: string, scan: AiScan | null = null, country: string | null = null, imageUrl: string | null = null): Promise<BuiltPlan> {
    const rules = async (reasons: string[]): Promise<BuiltPlan> => {
      const plan = buildPlan(await this.repo.candidates(market), profile);
      return {
        basis: 'self_reported',
        ruleVersion: RULE_VERSION,
        summary: null,
        plan: { ...plan, limitations: [...new Set([...plan.limitations, ...reasons])].sort() },
      };
    };
    const currency = MARKET_CURRENCY[market];
    if (!this.ai || !this.intake || !currency) {
      return rules([]);
    }
    const provider = this.ai.provider;
    // Built again without the photo (deleted after its one reading): the earlier reading of this same scan keeps the
    // plan's findings and doctor advice, and what it found still counts when products are picked.
    const reading = !imageUrl ? (scan?.photo_reading ?? null) : null;
    if (reading) {
      profile = { ...profile, concerns: concernsWithReading(profile.concerns, reading) };
    }
    try {
      let result: Awaited<ReturnType<AiRecommender['recommend']>>;
      let photoRefused = false;
      const asked = Date.now();
      try {
        result = await this.ai.recommend(toAiRequest(profile, market, currency, randomUUID(), scan, country, imageUrl));
      } catch (error) {
        // A second try is only worth it when the service answered quickly and was not just busy: otherwise the person
        // would wait twice, and Clara's own picks are the better answer.
        const busy = error instanceof AiServiceError && error.code === 'AI_BUSY';
        if (!imageUrl || busy || Date.now() - asked > PHOTO_RETRY_WITHIN_MS) {
          throw error;
        }
        // The photo could not be read (the service refused it or could not fetch it): try again with the phone's readings.
        this.logger.warn(`AI recommendation with the photo failed, retrying without it: ${error instanceof Error ? error.message : String(error)}`);
        result = await this.ai.recommend(toAiRequest(profile, market, currency, randomUUID(), scan, country));
        photoRefused = true;
      }
      // A live-camera scan sends its photo without the phone's readings (see withPhoto). When the AI answers without
      // having read the photo, those readings are still better than the questionnaire alone.
      if (imageUrl && scan?.frames?.length && !photoRefused && photoWasRead(result.response) === false) {
        photoRefused = true;
        if (Date.now() - asked <= PHOTO_RETRY_WITHIN_MS) {
          try {
            result = await this.ai.recommend(toAiRequest(profile, market, currency, randomUUID(), scan, country));
          } catch (error) {
            this.logger.warn(`AI recommendation with the phone's readings failed, keeping the first answer: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
      }
      const read = imageUrl ? (photoRefused ? false : photoWasRead(result.response)) : null;
      const aiScan: Pick<BuiltPlan, 'aiScan'> = read === null ? {} : { aiScan: read ? 'read' : 'photo_unread' };
      const found = result.response.products;
      const saved = await this.intake.save(found, market, this.markupBp, provider === 'stub' ? 'stub' : 'ai');
      const plan = planFromAi(found, saved, profile);
      const run: BuiltPlan['run'] = {
        provider,
        status: 'succeeded',
        modelVersion: result.response.model_version,
        schemaVersion: result.response.schema_version,
        confidence: result.response.confidence,
        returned: found.length + result.dropped.length,
        kept: plan.products.length,
        latencyMs: result.latencyMs,
        errorCode: null,
      };
      // What the AI said about the skin itself. It holds with or without products: doctor advice must never be lost.
      const said: Pick<BuiltPlan, 'safety' | 'scanResults' | 'photoIssues' | 'wellness'> = {
        safety:
          reading?.refer_to_professional && !result.response.safety.refer_to_professional
            ? { refer_to_professional: true, reason: reading.reason }
            : result.response.safety,
        scanResults: reading ? reading.scan_results : result.response.scan_results,
        // Only from a photo the service looked at now: an earlier reading carries its own (kept by the app).
        photoIssues: reading ? [] : result.response.photo_issues,
        wellness: wellnessForPlan(result.response.wellness, found, saved, plan),
      };
      if (plan.products.length === 0) {
        const byRules = await rules(['ai_no_usable_products']);
        this.logger.warn(`The AI service gave no usable products (${found.length} sent): ${result.response.limitations.join(' | ').slice(0, 500) || 'no reason given'}`);
        return { ...byRules, ...said, plan: { ...byRules.plan, limitations: [...byRules.plan.limitations, ...result.response.limitations] }, ...aiScan, run };
      }
      return {
        basis: 'ai_assisted',
        ruleVersion: `ai:${result.response.model_version ?? provider}`,
        summary: result.response.summary,
        ...said,
        // Clara's codes first, then the AI service's own sentences.
        plan: { ...plan, limitations: [...plan.limitations, ...result.response.limitations] },
        ...aiScan,
        run,
      };
    } catch (error) {
      const code = error instanceof AiServiceError ? error.code : 'AI_INTAKE_FAILED';
      this.logger.warn(`AI recommendation failed (${code}): ${error instanceof Error ? error.message : String(error)}`);
      const run: BuiltPlan['run'] = { provider, status: 'failed', modelVersion: null, schemaVersion: null, confidence: null, returned: 0, kept: 0, latencyMs: null, errorCode: code };
      // A failure while saving the products is Clara's own, not the AI service's.
      return { ...(await rules(['ai_unavailable'])), ...(error instanceof AiServiceError ? { aiScan: 'ai_failed' as const } : {}), run };
    }
  }

  async latest(user: AuthenticatedUser): Promise<RecommendationDto> {
    await this.users.getMe(user);
    const set = await this.repo.latest(user.id);
    if (!set) {
      throw new ApiException(
        404,
        ErrorCode.NOT_FOUND,
        'No recommendation has been created yet.',
      );
    }
    return this.present(set);
  }

  private async present(set: SetRow): Promise<RecommendationDto> {
    const items = await this.repo.items(set.id);
    const toDto = (item: ItemRow) => ({
      product_id: item.product_id,
      variant_id: item.variant_id,
      rank: item.rank,
      name: item.name,
      brand: item.brand,
      category_code: item.category_code,
      currency_code: item.currency_code,
      amount: item.amount,
      reason_codes: item.reason_codes,
      explanation: item.explanation,
      guidance: item.guidance ?? null,
    });
    const inBudget = items.filter((item) => item.tier !== 'best');
    const best = items.filter((item) => item.tier === 'best');
    return {
      id: set.id,
      basis: set.basis,
      rule_version: set.rule_version,
      limitations: set.limitations,
      summary: set.summary,
      safety: set.safety?.refer_to_professional ? set.safety : null,
      scan_results: set.scan_results ?? [],
      photo_issues: set.photo_issues ?? [],
      wellness: set.wellness ?? null,
      explanation_status: set.basis === 'ai_assisted' ? 'ai' : 'not_implemented',
      morning_title: MORNING_TITLE,
      evening_title: EVENING_TITLE,
      products: inBudget.map(toDto),
      best_products: best.map(toDto),
      budget: budgetSummary(set.budget_ceiling, inBudget, best),
      snapshot: null,
    };
  }
}

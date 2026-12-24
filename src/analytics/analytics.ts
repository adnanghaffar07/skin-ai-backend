import { Body, Controller, Get, HttpCode, Injectable, Module, Optional, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsISO8601, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard.js';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { OptionalAuth } from '../auth/optional-auth.decorator.js';
import { DatabaseService } from '../database/database.service.js';
import { PLATFORMS } from './platforms.js';
import { ActivityService, AdminActivityController } from './activity.js';
import { GoogleAnalyticsService, type SavedEvent } from './google-analytics.js';

/** The onboarding spec's events, in funnel order. */
export const ANALYTICS_EVENTS = [
  'onboarding_started',
  'question_answered',
  'questionnaire_completed',
  'scan_consent',
  'scan_completed',
  'preview_viewed',
  'registration_started',
  'registration_completed',
  'guest_continued',
  'first_routine_saved',
  'first_product_viewed',
  'first_purchase',
  'first_diary_entry',
] as const;

/** What people do in the app (from app 1.0.6), for the team's Activity page. No search words, answers or diary text. */
export const ACTIVITY_EVENTS = [
  'app_opened',
  'app_left',
  'screen_viewed',
  'product_viewed',
  'search_used',
  'wishlist_added',
  'wishlist_removed',
  'cart_added',
  'cart_removed',
  'checkout_started',
  'payment_started',
  'payment_failed',
  'order_paid',
] as const;

const EVENT_NAMES: string[] = [...ANALYTICS_EVENTS, ...ACTIVITY_EVENTS];

/** Only these short, non-personal details may travel with an event. Anything else is dropped. */
const ALLOWED_PROPERTIES: Record<string, RegExp> = {
  question_key: /^[a-z_]{1,40}$/,
  question_index: /^\d{1,2}$/,
  granted: /^(true|false)$/,
  method: /^(email|google|apple|saved_card|new_card)$/,
  result: /^[a-z_]{1,24}$/,
  source: /^[a-z_]{1,24}$/,
  screen: /^[A-Za-z]{1,40}$/,
  product_id: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
  quantity: /^\d{1,2}$/,
  results: /^\d{1,4}$/,
  seconds: /^\d{1,5}$/,
};
const MAX_AGE_MS = 7 * 86_400_000;

export function cleanProperties(properties: Record<string, unknown> | undefined): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(properties ?? {})) {
    const text = typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : null;
    if (text !== null && ALLOWED_PROPERTIES[key]?.test(text)) {
      clean[key] = text;
    }
  }
  return clean;
}

export class AnalyticsEventDto {
  @ApiProperty({ required: false, description: 'Random id of this event, so sending it twice (a lost answer) counts once.' }) @IsOptional() @IsUUID() id?: string;
  @ApiProperty({ enum: EVENT_NAMES }) @IsIn(EVENT_NAMES) name!: string;
  @ApiProperty({ description: 'When it happened on the phone.' }) @IsISO8601() occurred_at!: string;
  @ApiProperty({ required: false, description: 'question_key, question_index, granted, method, result, source, screen, product_id, quantity, results, seconds only.' })
  @IsOptional()
  @IsObject()
  properties?: Record<string, unknown>;
}

export class AnalyticsBatchDto {
  @ApiProperty({ description: 'Random id the app made on install. Not linked to a person unless they sign in.' })
  @IsUUID()
  anonymous_id!: string;

  @ApiProperty({ required: false, example: 'ios' }) @IsOptional() @IsIn(PLATFORMS) platform?: string;
  @ApiProperty({ required: false, example: '26.1' }) @IsOptional() @IsString() @MaxLength(32) os_version?: string;
  @ApiProperty({ required: false, example: '1.0.0' }) @IsOptional() @IsString() @MaxLength(32) app_version?: string;
  @ApiProperty({ required: false, example: 'en-US' }) @IsOptional() @IsString() @MaxLength(64) locale?: string;
  @ApiProperty({ required: false, example: 'samsung SM-G991B' }) @IsOptional() @IsString() @MaxLength(60) device?: string;
  @ApiProperty({ required: false, description: "The phone's clock when sending, to correct events from a phone set to the wrong time." }) @IsOptional() @IsISO8601() sent_at?: string;

  @ApiProperty({ required: false, description: 'When this visit began, in seconds since 1970.' }) @IsOptional() @IsInt() @Min(1) @Max(9_999_999_999) session_id?: number;
  @ApiProperty({ required: false, description: 'The "Share app usage" switch. Only true allows a copy to Google Analytics.' }) @IsOptional() @IsBoolean() share_usage?: boolean;

  @ApiProperty({ type: [AnalyticsEventDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => AnalyticsEventDto)
  events!: AnalyticsEventDto[];
}

export class FunnelQueryDto {
  @ApiProperty({ example: '2026-11-01' }) @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
  @ApiProperty({ example: '2026-11-30', description: 'Inclusive.' }) @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
  @ApiProperty({ required: false, enum: PLATFORMS }) @IsOptional() @IsIn(PLATFORMS) platform?: string;
  @ApiProperty({ required: false, example: 'US' }) @IsOptional() @Matches(/^[A-Z]{2}$/) country?: string;
}

export class FunnelStepDto {
  @ApiProperty() name!: string;
  @ApiProperty({ description: 'Installs that sent this event in the period.' }) installs!: number;
  @ApiProperty({ description: 'Times it was sent.' }) events!: number;
  @ApiProperty({ type: Number, nullable: true, description: 'installs as a share of onboarding_started installs, 0-100.' })
  percent_of_start!: number | null;
}

export class FunnelDto {
  @ApiProperty({ type: [FunnelStepDto] }) steps!: FunnelStepDto[];
  @ApiProperty({ type: [Object], description: 'Installs per platform and country that started onboarding.' })
  segments!: { platform: string | null; country: string | null; installs: number }[];
}

/** Roughly where a phone is, from its internet connection. Worked out by the hosting edge; the IP address is not kept. */
export interface Place {
  country: string | null;
  region: string | null;
  city: string | null;
}

/** Reads the hosting edge's headers. A city name arrives percent-encoded ("S%C3%A3o%20Paulo"). */
export function placeOf(header: (name: string) => string | undefined): Place {
  const country = header('x-vercel-ip-country');
  const region = header('x-vercel-ip-country-region');
  let city = header('x-vercel-ip-city') ?? '';
  try {
    city = decodeURIComponent(city);
  } catch {
    city = '';
  }
  return {
    country: country && /^[A-Z]{2}$/.test(country) ? country : null,
    region: region && /^[A-Z0-9]{1,8}$/.test(region) ? region : null,
    city: /^[\p{L}\p{M}\p{N} .,'’()/-]{1,80}$/u.test(city) ? city : null,
  };
}

/** "zh-Hans-CN" fits; anything longer keeps its language and region. Never a reason to refuse someone's events. */
export function cleanLocale(locale: string | undefined): string | null {
  return /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8}){0,2}/.exec(locale ?? '')?.[0].slice(0, 16).replace(/-$/, '') ?? null;
}

/** A phone whose clock is off by more than this has its events moved to the real time. Less is just the time to send. */
const CLOCK_SLACK_MS = 2 * 60_000;

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly database: DatabaseService,
    @Optional() private readonly google?: GoogleAnalyticsService,
  ) {}

  async record(batch: AnalyticsBatchDto, userId: string | null, place: Place, now = new Date()): Promise<{ accepted: number }> {
    // Clock skew is fine; events from far in the future or more than a week old are not.
    const off = batch.sent_at ? now.getTime() - Date.parse(batch.sent_at) : 0;
    const shift = Math.abs(off) > CLOCK_SLACK_MS ? off : 0;
    const timed = batch.events.map((event) => ({ ...event, occurred_at: new Date(Date.parse(event.occurred_at) + shift).toISOString() }));
    const events = timed.filter((event) => {
      const at = Date.parse(event.occurred_at);
      return at <= now.getTime() + 3_600_000 && at >= now.getTime() - MAX_AGE_MS;
    });
    if (events.length === 0) {
      return { accepted: 0 };
    }
    const locale = cleanLocale(batch.locale);
    const device = batch.device?.replace(/[^\w .,()+/-]/g, '').trim() || null;
    const saved = await this.database.query<SavedEvent>(
      `
      insert into public.analytics_events
        (id, name, anonymous_id, user_id, occurred_at, platform, os_version, app_version, country, locale, region, city, device, properties)
      select coalesce(e.id, gen_random_uuid()), e.name, $1, (select u.id from public.users u where u.id = $2::uuid), e.occurred_at, $3, $4, $5, $6, $7, $9, $10, $11, e.properties
      from jsonb_to_recordset($8::jsonb) as e(id uuid, name text, occurred_at timestamptz, properties jsonb)
      on conflict do nothing
      returning name, occurred_at, properties
      `,
      [
        batch.anonymous_id,
        userId,
        batch.platform ?? null,
        batch.os_version ?? null,
        batch.app_version ?? null,
        place.country,
        locale,
        JSON.stringify(events.map((event) => ({ id: event.id, name: event.name, occurred_at: event.occurred_at, properties: cleanProperties(event.properties) }))),
        place.region,
        place.city,
        device,
      ],
    );
    // Only events saved just now: one sent twice by the phone must not count twice at Google either.
    if (batch.share_usage === true && saved.length > 0) {
      await this.google?.share(
        saved,
        { anonymousId: batch.anonymous_id, sessionId: batch.session_id ?? null, platform: batch.platform ?? null, osVersion: batch.os_version ?? null, appVersion: batch.app_version ?? null, device, locale, ...place },
        userId,
      );
    }
    return { accepted: events.length };
  }

  async funnel(query: FunnelQueryDto): Promise<FunnelDto> {
    const params = [query.from, query.to, query.platform ?? null, query.country ?? null];
    const where = `occurred_at >= $1::date and occurred_at < $2::date + 1
      and ($3::text is null or platform = $3) and ($4::text is null or country = $4)`;
    const rows = await this.database.query<{ name: string; installs: string; events: string }>(
      `select name, count(distinct anonymous_id) as installs, count(*) as events
       from public.analytics_events where ${where} group by name`,
      params,
    );
    const segments = await this.database.query<{ platform: string | null; country: string | null; installs: string }>(
      `select platform, country, count(distinct anonymous_id) as installs
       from public.analytics_events where ${where} and name = 'onboarding_started'
       group by platform, country order by 3 desc limit 50`,
      params,
    );
    const byName = new Map(rows.map((row) => [row.name, row]));
    const started = Number(byName.get('onboarding_started')?.installs ?? 0);
    return {
      steps: ANALYTICS_EVENTS.map((name) => {
        const installs = Number(byName.get(name)?.installs ?? 0);
        return {
          name,
          installs,
          events: Number(byName.get(name)?.events ?? 0),
          percent_of_start: started ? Math.round((installs / started) * 1000) / 10 : null,
        };
      }),
      segments: segments.map((row) => ({ platform: row.platform, country: row.country, installs: Number(row.installs) })),
    };
  }
}

@ApiTags('Analytics')
@Controller('events')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @OptionalAuth()
  @Post()
  @HttpCode(202)
  @ApiOperation({
    summary: 'Send app events',
    description:
      'Up to 50 events per call, signed in or not. Only the listed events and a few short details are kept: never search words, answers, diary text or card details. The country, region and city come from the hosting edge and are approximate; the IP address itself is never kept.',
  })
  record(@Req() request: Request, @Body() batch: AnalyticsBatchDto): Promise<{ accepted: number }> {
    const user = (request as AuthenticatedRequest).user;
    return this.analytics.record(batch, user?.id ?? null, placeOf((name) => request.header(name)));
  }
}

@ApiTags('Admin: analytics')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Only accounts with the admin role.' })
@UseGuards(AdminGuard)
@Controller('admin/analytics')
export class AdminAnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('funnel')
  @ApiOperation({
    summary: 'Onboarding-to-diary funnel',
    description: 'How many installs reached each of the 13 events in the period, as a share of those that started onboarding. Filter by platform or country.',
  })
  @ApiOkResponse({ type: FunnelDto })
  funnel(@Query() query: FunnelQueryDto): Promise<FunnelDto> {
    return this.analytics.funnel(query);
  }
}

@Module({
  controllers: [AnalyticsController, AdminAnalyticsController, AdminActivityController],
  providers: [AnalyticsService, ActivityService, GoogleAnalyticsService, AdminGuard],
})
export class AnalyticsModule {}

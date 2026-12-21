import 'reflect-metadata';
import { plainToInstance, Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, IsUrl, Matches, Max, Min, validateSync } from 'class-validator';

export const NODE_ENVS = ['development', 'test', 'production'] as const;
export type NodeEnv = (typeof NODE_ENVS)[number];

export const AI_SERVICE_MODES = ['off', 'stub', 'http'] as const;
export const PAYMENTS_MODES = ['off', 'stripe'] as const;
export const EMAIL_MODES = ['off', 'resend'] as const;
export type EmailMode = (typeof EMAIL_MODES)[number];
export type PaymentsMode = (typeof PAYMENTS_MODES)[number];
export type AiServiceMode = (typeof AI_SERVICE_MODES)[number];

export const DEFAULT_SUPABASE_URL =
  'https://iwfcfomrrsltczksyoaz.supabase.co';
export const DEFAULT_PUBLIC_BASE_URL = 'https://www.claraskin.ai';
/** Supabase's publishable key is meant to be public (the app ships it too); the password-reset page needs it. */
export const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_mc89QElgn31NiMWUX08kMw_4u1tdih2';

export class EnvironmentVariables {
  @IsIn(NODE_ENVS)
  NODE_ENV!: NodeEnv;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT!: number;

  @IsUrl({ require_protocol: true, protocols: ['https'] })
  SUPABASE_URL!: string;

  @IsString()
  @Matches(/^sb_publishable_/)
  SUPABASE_PUBLISHABLE_KEY!: string;

  /**
   * Supabase secret key (sb_secret_..., or the older service_role key), used only for the private scan-photos bucket.
   * Without it photo uploads answer 503.
   */
  @IsOptional()
  @IsString()
  @Matches(/^(sb_secret_|eyJ)/)
  SUPABASE_SECRET_KEY?: string;

  @IsOptional()
  @IsString()
  @Matches(/^postgres(ql)?:\/\//)
  DATABASE_URL?: string;

  /** '1' answers every API call with 503 while the database is moved. See docs/USA_MIGRATION.md. */
  @IsOptional()
  @IsIn(['0', '1'])
  MAINTENANCE?: string;

  /** PEM text of the database CA. When set, the TLS certificate is verified. */
  @IsOptional()
  @IsString()
  DATABASE_SSL_CA?: string;

  /** Comma-separated browser origins allowed by CORS. Empty in production means CORS is off. */
  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  RATE_LIMIT_PER_MINUTE!: number;

  /**
   * Where product recommendations come from. 'http' calls the AI service, 'stub' uses the built-in stand-in (development
   * only: it creates clearly marked test products), 'off' uses Clara's own rules. Defaults to 'http' when AI_SERVICE_URL
   * is set, otherwise 'off'.
   */
  @IsIn(AI_SERVICE_MODES)
  AI_SERVICE_MODE!: AiServiceMode;

  @IsOptional()
  @IsUrl({ require_protocol: true, protocols: ['https'], require_tld: true })
  AI_SERVICE_URL?: string;

  @IsOptional()
  @IsString()
  AI_SERVICE_KEY?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(120000)
  AI_TIMEOUT_MS!: number;

  /** Added to the store price to get Clara's price, in percent. */
  @Type(() => Number)
  @Min(0)
  @Max(100)
  PRICE_MARKUP_PERCENT!: number;

  /**
   * How orders are paid. 'stripe' sends the customer to Stripe Checkout (Stripe's own payment page); 'off' turns
   * checkout off. Defaults to 'stripe' when STRIPE_SECRET_KEY is set, otherwise 'off'.
   */
  @IsIn(PAYMENTS_MODES)
  PAYMENTS_MODE!: PaymentsMode;

  /** Stripe secret key: sk_test_... while testing, sk_live_... for real payments. */
  @IsOptional()
  @IsString()
  STRIPE_SECRET_KEY?: string;

  /** Signing secret of the Stripe webhook endpoint (whsec_...), used to check that events really come from Stripe. */
  @IsOptional()
  @IsString()
  STRIPE_WEBHOOK_SECRET?: string;

  /** Public address of this API, used for the pages Stripe sends the customer back to. */
  @IsUrl({ require_protocol: true, protocols: ['https', 'http'], require_tld: false })
  PUBLIC_BASE_URL!: string;

  /** resend: emails go out through Resend. off: nothing is sent (each email is only logged). */
  @IsIn(EMAIL_MODES)
  EMAIL_MODE!: EmailMode;

  /** Resend API key (re_...) with sending access. */
  @IsOptional()
  @IsString()
  RESEND_API_KEY?: string;

  /** Sender, on a domain verified in Resend, e.g. "Clara <hello@example.com>". */
  @IsOptional()
  @IsString()
  EMAIL_FROM?: string;

  /** Where customer replies go, e.g. the team inbox. */
  @IsOptional()
  @IsEmail()
  EMAIL_REPLY_TO?: string;

  /** Secret of Supabase's Send Email Hook (v1,whsec_...), so only Supabase can ask this API to send sign-in emails. */
  @IsOptional()
  @IsString()
  SUPABASE_EMAIL_HOOK_SECRET?: string;

  /**
   * Firebase service-account JSON (or base64 of it), for push notifications through FCM. Without it no push is sent.
   */
  @IsOptional()
  @IsString()
  FIREBASE_SERVICE_ACCOUNT?: string;
}

export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const validated = plainToInstance(
    EnvironmentVariables,
    {
      NODE_ENV: config.NODE_ENV ?? 'development',
      PORT: config.PORT ?? 3000,
      SUPABASE_URL: config.SUPABASE_URL ?? DEFAULT_SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY: config.SUPABASE_PUBLISHABLE_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY,
      DATABASE_URL: config.DATABASE_URL || undefined,
      MAINTENANCE: config.MAINTENANCE || undefined,
      DATABASE_SSL_CA: config.DATABASE_SSL_CA || undefined,
      CORS_ORIGINS: config.CORS_ORIGINS || undefined,
      RATE_LIMIT_PER_MINUTE: config.RATE_LIMIT_PER_MINUTE ?? 120,
      AI_SERVICE_MODE: config.AI_SERVICE_MODE || (config.AI_SERVICE_URL ? 'http' : 'off'),
      AI_SERVICE_URL: config.AI_SERVICE_URL || undefined,
      AI_SERVICE_KEY: config.AI_SERVICE_KEY || undefined,
      AI_TIMEOUT_MS: config.AI_TIMEOUT_MS ?? 30000,
      PRICE_MARKUP_PERCENT: config.PRICE_MARKUP_PERCENT ?? 8.5,
      PAYMENTS_MODE: config.PAYMENTS_MODE || (config.STRIPE_SECRET_KEY ? 'stripe' : 'off'),
      STRIPE_SECRET_KEY: config.STRIPE_SECRET_KEY || undefined,
      STRIPE_WEBHOOK_SECRET: config.STRIPE_WEBHOOK_SECRET || undefined,
      PUBLIC_BASE_URL: config.PUBLIC_BASE_URL || DEFAULT_PUBLIC_BASE_URL,
      EMAIL_MODE: config.EMAIL_MODE || (config.RESEND_API_KEY ? 'resend' : 'off'),
      RESEND_API_KEY: config.RESEND_API_KEY || undefined,
      EMAIL_FROM: config.EMAIL_FROM || undefined,
      EMAIL_REPLY_TO: config.EMAIL_REPLY_TO || undefined,
      SUPABASE_EMAIL_HOOK_SECRET: config.SUPABASE_EMAIL_HOOK_SECRET || undefined,
      SUPABASE_SECRET_KEY: config.SUPABASE_SECRET_KEY || undefined,
      FIREBASE_SERVICE_ACCOUNT: config.FIREBASE_SERVICE_ACCOUNT || undefined,
    },
    { enableImplicitConversion: true },
  );
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    const messages = errors
      .flatMap((error) => Object.values(error.constraints ?? {}))
      .join('; ');
    throw new Error(`Environment validation failed: ${messages}`);
  }
  if (validated.AI_SERVICE_MODE === 'http' && (!validated.AI_SERVICE_URL || !validated.AI_SERVICE_KEY)) {
    throw new Error('Environment validation failed: AI_SERVICE_MODE=http needs AI_SERVICE_URL and AI_SERVICE_KEY.');
  }
  // The stand-in creates test products in the database; it must never run against real customers.
  if (validated.AI_SERVICE_MODE === 'stub' && validated.NODE_ENV === 'production') {
    throw new Error('Environment validation failed: AI_SERVICE_MODE=stub is not allowed in production.');
  }
  if (
    validated.PAYMENTS_MODE === 'stripe' &&
    (!validated.STRIPE_SECRET_KEY?.startsWith('sk_') || !validated.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_'))
  ) {
    throw new Error(
      'Environment validation failed: PAYMENTS_MODE=stripe needs STRIPE_SECRET_KEY (sk_...) and STRIPE_WEBHOOK_SECRET (whsec_...).',
    );
  }
  if (
    validated.EMAIL_MODE === 'resend' &&
    (!validated.RESEND_API_KEY?.startsWith('re_') || !/^(.+<)?[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>?$/.test(validated.EMAIL_FROM ?? ''))
  ) {
    throw new Error(
      'Environment validation failed: EMAIL_MODE=resend needs RESEND_API_KEY (re_...) and EMAIL_FROM (e.g. "Clara <hello@example.com>").',
    );
  }
  if (validated.SUPABASE_EMAIL_HOOK_SECRET && !validated.SUPABASE_EMAIL_HOOK_SECRET.startsWith('v1,whsec_')) {
    throw new Error('Environment validation failed: SUPABASE_EMAIL_HOOK_SECRET must be the v1,whsec_... value Supabase shows.');
  }
  return validated;
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { importPKCS8, SignJWT } from 'jose';
import { DatabaseService } from '../database/database.service.js';

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
const TIMEOUT_MS = 10_000;
/** A Google access token is used until this long before it expires, then a new one is fetched. */
const REFRESH_EARLY_MS = 5 * 60 * 1000;

export interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  private_key_id?: string;
  token_uri?: string;
}

export interface PushMessage {
  title: string;
  body: string;
  /** FCM data values must be strings. */
  data: Record<string, string>;
}

/** sent: FCM accepted it. invalid: the token is dead and its row was deleted. failed: anything else (try again later). */
export type PushResult = 'sent' | 'invalid' | 'failed';

type Fetch = typeof fetch;

/**
 * FIREBASE_SERVICE_ACCOUNT holds the service-account JSON from Firebase (Project settings > Service accounts), either
 * as the JSON itself or base64 of it. Returns null when it is missing or unusable; never echoes the value.
 */
export function readServiceAccount(raw: string | undefined): ServiceAccount | null {
  const value = raw?.trim();
  if (!value) {
    return null;
  }
  let parsed: Partial<ServiceAccount>;
  try {
    const json = value.startsWith('{') ? value : Buffer.from(value, 'base64').toString('utf8');
    parsed = JSON.parse(json) as Partial<ServiceAccount>;
  } catch {
    return null;
  }
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    return null;
  }
  // Hosting settings sometimes keep the key's line breaks as the two characters \n.
  return { ...parsed, private_key: parsed.private_key.replace(/\\n/g, '\n') } as ServiceAccount;
}

type FcmError = { status?: string; message?: string; details?: { '@type'?: string; errorCode?: string }[] };

/**
 * True when FCM's error means the token will never work again, so its device row should go: UNREGISTERED (the app was
 * removed or the token replaced), NOT_FOUND from FCM itself, or INVALID_ARGUMENT about the registration token. A wrong
 * project or a bad message is answered without FCM's own error detail, so it never deletes devices.
 */
export function isDeadToken(error: FcmError | undefined): boolean {
  const details = error?.details ?? [];
  const codes = details.map(detail => detail.errorCode);
  const fromFcm = details.some(detail => detail['@type']?.endsWith('google.firebase.fcm.v1.FcmError'));
  if (codes.includes('UNREGISTERED')) {
    return true;
  }
  if (error?.status === 'NOT_FOUND' && fromFcm) {
    return true;
  }
  return (error?.status === 'INVALID_ARGUMENT' || codes.includes('INVALID_ARGUMENT')) && /registration token/i.test(error?.message ?? '');
}

/**
 * Sends push notifications through Firebase Cloud Messaging's HTTP v1 API, without the Firebase SDK: a service-account
 * JWT (RS256, signed with jose) is exchanged for an OAuth access token, which is cached until 5 minutes before it
 * expires. Without FIREBASE_SERVICE_ACCOUNT it is disabled and sends nothing. Never logs tokens or keys.
 */
@Injectable()
export class FcmSender {
  private readonly logger = new Logger('Push');
  private readonly account: ServiceAccount | null;
  private accessToken: { value: string; refreshAt: number } | null = null;
  /** Replaced in tests. */
  fetch: Fetch = (input, init) => fetch(input, init);
  now: () => number = () => Date.now();

  constructor(
    config: ConfigService,
    private readonly database: DatabaseService,
  ) {
    this.account = readServiceAccount(config.get<string>('FIREBASE_SERVICE_ACCOUNT'));
    if (config.get<string>('FIREBASE_SERVICE_ACCOUNT') && !this.account) {
      this.logger.warn('FIREBASE_SERVICE_ACCOUNT is set but is not a usable service-account JSON; push is off.');
    }
  }

  get enabled(): boolean {
    return this.account !== null;
  }

  async send(token: string, message: PushMessage): Promise<PushResult> {
    if (!this.account) {
      return 'failed';
    }
    try {
      let response = await this.post(token, message);
      if (response.status === 401) {
        // The cached access token was revoked or expired early: one more try with a fresh one.
        this.accessToken = null;
        response = await this.post(token, message);
      }
      if (response.ok) {
        return 'sent';
      }
      const body = (await response.json().catch(() => ({}))) as { error?: FcmError };
      if (isDeadToken(body.error)) {
        await this.database.query('delete from public.push_devices where token = $1', [token]);
        return 'invalid';
      }
      this.logger.warn(`FCM ${response.status} ${body.error?.status ?? ''}`.trim());
      return 'failed';
    } catch (error) {
      this.logger.warn(`FCM could not be reached: ${error instanceof Error ? error.message : 'unknown error'}`);
      return 'failed';
    }
  }

  private async post(token: string, message: PushMessage): Promise<Response> {
    const accessToken = await this.getAccessToken();
    return this.request(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(this.account!.project_id)}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          token,
          notification: { title: message.title, body: message.body },
          data: message.data,
          android: { priority: 'high', notification: { channel_id: 'shopping' } },
          apns: { payload: { aps: { sound: 'default' } } },
        },
      }),
    });
  }

  private async getAccessToken(): Promise<string> {
    if (this.accessToken && this.now() < this.accessToken.refreshAt) {
      return this.accessToken.value;
    }
    const account = this.account!;
    const tokenUri = account.token_uri || DEFAULT_TOKEN_URI;
    const issuedAt = Math.floor(this.now() / 1000);
    const assertion = await new SignJWT({ scope: SCOPE })
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT', ...(account.private_key_id ? { kid: account.private_key_id } : {}) })
      .setIssuer(account.client_email)
      .setSubject(account.client_email)
      .setAudience(tokenUri)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + 3600)
      .sign(await importPKCS8(account.private_key, 'RS256'));
    const response = await this.request(tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
    });
    const body = (await response.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
    if (!response.ok || !body.access_token) {
      // Google's error code (e.g. invalid_grant) says what is wrong and never contains the key.
      throw new Error(`Google token ${response.status} ${body.error ?? ''}`.trim());
    }
    this.accessToken = { value: body.access_token, refreshAt: this.now() + (body.expires_in ?? 3600) * 1000 - REFRESH_EARLY_MS };
    return body.access_token;
  }

  private async request(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      return await this.fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }
}

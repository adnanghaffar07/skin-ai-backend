import { EMAIL_LINKS_URL, REQUEST_TIMEOUT_MS, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';
import { ApiError, NETWORK_MESSAGE } from './errors';
import { apiLog } from './log';
import { adoptSavedSession, getSession, Session, setSession } from './session';

/** Sign-up, sign-in and token refresh with Supabase Auth. The password goes to Supabase only, never to the Clara API. */

type TokenResponse = { access_token?: string; refresh_token?: string; expires_in?: number; expires_at?: number; user?: { email?: string; identities?: unknown[] } };

const FRIENDLY: Record<string, string> = {
  invalid_credentials: 'The email or password is not right.',
  user_already_exists: 'An account with this email already exists. Try signing in.',
  email_exists: 'An account with this email already exists. Try signing in.',
  email_not_confirmed: 'Please confirm your email first, then sign in.',
  weak_password: 'Choose a stronger password (at least 6 characters).',
  over_request_rate_limit: 'Too many tries. Wait a minute and try again.',
  over_email_send_rate_limit: 'Too many emails were sent. Wait a minute and try again.',
  validation_failed: 'That email address is not valid. Check it and try again.',
  email_address_invalid: 'That email address is not valid. Check it and try again.',
  email_address_not_authorized: 'We can’t send email to that address. Please use another one.',
  signup_disabled: 'Sign-ups are turned off right now.',
};

async function supabase(path: string, body: unknown, accessToken?: string): Promise<TokenResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  apiLog(`auth POST ${path}`, body);
  let response: Response;
  let text = '';
  try {
    response = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY, ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    // Read inside the time limit, so a reply that stalls half-way also times out.
    text = await response.text();
  } catch (error) {
    apiLog(`auth ${path} network error`, String(error));
    throw new ApiError(0, 'NETWORK', NETWORK_MESSAGE);
  } finally {
    clearTimeout(timer);
  }
  // A gateway error can come back as an HTML page, not JSON: it is then treated as an empty reply with that status.
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = {};
  }
  apiLog(`auth ${path} -> ${response.status}`, response.ok ? { ok: true } : data);
  if (!response.ok) {
    const code = String(data.error_code ?? data.error ?? 'AUTH_ERROR');
    // Never show a raw server failure ("502", "unexpected_failure"): a server problem gets a plain message.
    const fallback = response.status >= 500 ? 'We couldn’t finish that right now. Please try again in a minute.' : String(data.msg ?? data.error_description ?? data.message ?? 'Something went wrong. Please try again.');
    const message = FRIENDLY[code] ?? fallback;
    throw new ApiError(response.status, code, message);
  }
  return data as TokenResponse;
}

/** Auth error codes that are about the email address itself, so the screen shows them on the email field. */
export const EMAIL_ERROR_CODES = ['validation_failed', 'email_address_invalid', 'email_address_not_authorized', 'email_exists', 'user_already_exists'];

/** Emails are not case sensitive, and a phone keyboard may have capitalised the first letter. */
const normalizeEmail = (email: string) => email.trim().toLowerCase();

function toSession(data: TokenResponse, fallbackEmail: string): Session | null {
  if (!data.access_token || !data.refresh_token) {
    return null;
  }
  const expiresAt = data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600);
  return { accessToken: data.access_token, refreshToken: data.refresh_token, expiresAt, email: data.user?.email ?? fallbackEmail };
}

export async function signInWithPassword(email: string, password: string): Promise<Session> {
  const data = await supabase('/token?grant_type=password', { email: normalizeEmail(email), password });
  const session = toSession(data, normalizeEmail(email));
  if (!session) {
    throw new ApiError(500, 'NO_SESSION', 'Sign-in did not return a session. Please try again.');
  }
  await setSession(session);
  return session;
}

export type SocialProvider = 'google' | 'apple';

/**
 * Signs in with a token from Google or Apple: Supabase checks it with the provider and returns a session, creating the
 * account the first time. `nonce` is the raw value whose hash Apple signed (Google's is not checked; see Supabase setup).
 */
export async function signInWithIdToken(provider: SocialProvider, idToken: string, nonce?: string): Promise<Session> {
  const data = await supabase('/token?grant_type=id_token', { provider, id_token: idToken, ...(nonce ? { nonce } : {}) });
  const session = toSession(data, data.user?.email ?? '');
  if (!session) {
    throw new ApiError(500, 'NO_SESSION', 'Sign-in did not return a session. Please try again.');
  }
  await setSession(session);
  return session;
}

/**
 * Pages on the Clara API that Supabase's emails open. They must be listed under Redirect URLs in Supabase
 * (Authentication > URL Configuration); otherwise Supabase falls back to its Site URL.
 */
const EMAIL_CONFIRMED_PAGE = `${EMAIL_LINKS_URL}/auth/confirmed`;
const RESET_PASSWORD_PAGE = `${EMAIL_LINKS_URL}/auth/reset-password`;
const redirect = (page: string) => `redirect_to=${encodeURIComponent(page)}`;

/** Emails a link to choose a new password. Supabase answers the same whether or not the account exists. */
export async function sendPasswordReset(email: string): Promise<void> {
  await supabase(`/recover?${redirect(RESET_PASSWORD_PAGE)}`, { email: normalizeEmail(email) });
}

/** `session` is null when Supabase wants the email confirmed first (no token is given until then). */
export async function signUpWithPassword(email: string, password: string, name: string): Promise<{ session: Session | null }> {
  const data = await supabase(`/signup?${redirect(EMAIL_CONFIRMED_PAGE)}`, { email: normalizeEmail(email), password, data: { display_name: name.trim() } });
  // With email confirmation on, Supabase answers a sign-up for an email that already has an account with a normal
  // reply (no email is sent), so outsiders cannot test which emails are registered. That reply has no identities: say
  // the account exists instead of "check your email" (QA).
  // Without a session Supabase returns the user itself (not under `user`), so both places are looked at.
  const identities = (data.user ?? (data as { identities?: unknown[] })).identities;
  if (!data.access_token && Array.isArray(identities) && identities.length === 0) {
    throw new ApiError(422, 'user_already_exists', FRIENDLY.user_already_exists);
  }
  const session = toSession(data, normalizeEmail(email));
  if (session) {
    await setSession(session);
  }
  return { session };
}

let refreshing: Promise<Session | null> | null = null;

/** One tab renews the login at a time (web); a browser without locks simply runs the task. */
const oneTabAtATime = <T>(task: () => Promise<T>): Promise<T> =>
  typeof navigator !== 'undefined' && navigator.locks ? (navigator.locks.request('clara-session', task) as Promise<T>) : task();

/** Trades the refresh token for a new access token. Several callers at once share one request. */
export function refreshSession(): Promise<Session | null> {
  if (!refreshing) {
    const used = getSession()?.refreshToken;
    refreshing = oneTabAtATime(async () => {
      if (!used) {
        return null;
      }
      // Another tab may have renewed the login (or signed out) while this one waited: its refresh token is spent.
      const session = await adoptSavedSession();
      if (!session || session.refreshToken !== used) {
        return session;
      }
      try {
        const data = await supabase('/token?grant_type=refresh_token', { refresh_token: session.refreshToken });
        const next = toSession(data, session.email);
        await setSession(next);
        return next;
      } catch (error) {
        // A refresh token that Supabase rejects will never work again: the person has to sign in once more.
        if (error instanceof ApiError && !error.isNetwork) {
          await setSession(null, 'expired');
        }
        throw error;
      }
    }).finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

export async function signOutOfSupabase() {
  const session = getSession();
  await setSession(null);
  if (session) {
    // Best effort: the token is already forgotten on this phone, so a failure here does not matter.
    // scope=local ends the login in this browser only; without it Supabase signs the person out on every device.
    supabase('/logout?scope=local', {}, session.accessToken).catch(() => {});
  }
}

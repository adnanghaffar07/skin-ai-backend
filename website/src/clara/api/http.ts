import { refreshSession } from './auth';
import { API_BASE_URL, REQUEST_TIMEOUT_MS } from './config';
import { ApiError, NETWORK_MESSAGE } from './errors';
import { apiLog } from './log';
import { getSession, loadSession } from './session';

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** False for the few calls that work without signing in; 'optional' sends the token only when there is one (product browsing). */
  auth?: boolean | 'optional';
  /** Extra request headers (for example Idempotency-Key). */
  headers?: Record<string, string>;
  /** Try once more if the server answers 500 (the very first GET /me creates the user and can fail once). */
  retryOnServerError?: boolean;
  /** Overrides REQUEST_TIMEOUT_MS for a slow call (building a plan waits for the AI service). */
  timeoutMs?: number;
};

const EXPIRY_MARGIN_SECONDS = 60;

async function currentToken(): Promise<string> {
  await loadSession();
  let session = getSession();
  if (!session) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Please sign in again.');
  }
  if (session.expiresAt - Math.floor(Date.now() / 1000) < EXPIRY_MARGIN_SECONDS) {
    session = await refreshSession();
    if (!session) {
      throw new ApiError(401, 'UNAUTHENTICATED', 'Please sign in again.');
    }
  }
  return session.accessToken;
}

/** A finished reply. The body is read before the time limit stops, so a reply that stalls half-way also times out. */
type Reply = { status: number; ok: boolean; text: string };

async function send(path: string, options: Options, token?: string): Promise<Reply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers: { Accept: 'application/json', ...options.headers, ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    return { status: response.status, ok: response.ok, text: await response.text() };
  } catch (error) {
    apiLog(`${options.method ?? 'GET'} ${path} network error`, String(error));
    throw new ApiError(0, 'NETWORK', NETWORK_MESSAGE);
  } finally {
    clearTimeout(timer);
  }
}

/** Calls the Clara API and returns the parsed JSON. Adds the token, renews it when it is about to run out, and turns failures into ApiError. */
export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const method = options.method ?? 'GET';
  await loadSession();
  const auth = options.auth === 'optional' ? !!getSession() : options.auth !== false;
  let token = auth ? await currentToken() : undefined;
  apiLog(`${method} ${path}`, options.body);

  let response = await send(path, options, token);
  if (response.status === 401 && auth) {
    // The token was refused (for example it expired while the app was asleep): renew it and try once more.
    apiLog(`${method} ${path} -> 401, refreshing the token`);
    const session = await refreshSession();
    token = session?.accessToken;
    if (token) {
      response = await send(path, options, token);
    }
  }
  if (response.status >= 500 && options.retryOnServerError) {
    apiLog(`${method} ${path} -> ${response.status}, trying again`);
    response = await send(path, options, token);
  }

  const { text } = response;
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  apiLog(`${method} ${path} -> ${response.status}`, response.ok ? undefined : data);

  if (!response.ok) {
    const body = (data ?? {}) as { code?: string; message?: string; requestId?: string; details?: unknown[] };
    // Planned maintenance has its own message; any other server failure gets a plain one.
    const message = response.status >= 500 && body.code !== 'MAINTENANCE' ? 'The server had a problem. Please try again in a moment.' : body.message ?? 'Something went wrong. Please try again.';
    throw new ApiError(response.status, body.code ?? 'ERROR', message, body.requestId, body.details);
  }
  return data as T;
}

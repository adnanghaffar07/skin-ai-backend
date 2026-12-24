/**
 * One place for the "[api]" console lines, so a request can be followed in Metro or logcat. Tokens and passwords are
 * blanked before anything is printed.
 */
import { API_LOGS } from './config';

const SECRET_KEYS = ['password', 'access_token', 'refresh_token', 'authorization', 'apikey'];

const clean = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(clean);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, SECRET_KEYS.includes(key.toLowerCase()) ? '***' : clean(item)]));
  }
  return value;
};

export function apiLog(message: string, detail?: unknown) {
  if (!API_LOGS) {
    return;
  }
   
  console.log(`[api] ${message}`, detail === undefined ? '' : JSON.stringify(clean(detail)));
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../store/storage';
import { apiLog } from './log';

/** What Supabase gave us at sign-in: the token the Clara API wants, and the one that gets a new token when it runs out. */
export type Session = {
  accessToken: string;
  refreshToken: string;
  /** Unix seconds. */
  expiresAt: number;
  email: string;
};

let current: Session | null = null;
let loaded: Promise<void> | null = null;
/** Why the session changed: the person signed out, or the server stopped accepting the login. */
export type SessionChange = 'signed-in' | 'signed-out' | 'expired';
const listeners = new Set<(session: Session | null, change: SessionChange) => void>();

/** Reads the saved session once (call before the first request after the app starts). */
export function loadSession(): Promise<void> {
  if (!loaded) {
    loaded = AsyncStorage.getItem(STORAGE_KEYS.session)
      .then(raw => {
        current = raw ? (JSON.parse(raw) as Session) : null;
        apiLog('session loaded', { signedIn: !!current });
      })
      .catch(() => {
        current = null;
      });
  }
  return loaded;
}

export const getSession = () => current;

/**
 * Web only: takes over the login another tab of this browser saved. Supabase's refresh tokens work once, so a tab must
 * use the newest one, and signing out in one tab signs out the others.
 */
export async function adoptSavedSession(): Promise<Session | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.session).catch(() => null);
  current = raw ? (JSON.parse(raw) as Session) : null;
  return current;
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEYS.session) {
      return;
    }
    const before = current;
    adoptSavedSession().then(session => {
      // A renewed token for the same person is not a new sign-in.
      if (before?.email !== session?.email) {
        listeners.forEach(listener => listener(session, session ? 'signed-in' : 'signed-out'));
      }
    });
  });
}

export async function setSession(session: Session | null, change: SessionChange = session ? 'signed-in' : 'signed-out') {
  current = session;
  loaded = Promise.resolve();
  listeners.forEach(listener => listener(session, change));
  try {
    if (session) {
      await AsyncStorage.setItem(STORAGE_KEYS.session, JSON.stringify(session));
    } else {
      await AsyncStorage.removeItem(STORAGE_KEYS.session);
    }
  } catch {
    // The session still works for this run of the app; it is just not remembered.
  }
}

export function onSessionChange(listener: (session: Session | null, change: SessionChange) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

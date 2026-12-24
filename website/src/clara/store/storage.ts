import { Dispatch, SetStateAction, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Every key the app writes, so a sign-out or a reset can find them. */
export const STORAGE_KEYS = {
  user: 'clara.user',
  answers: 'clara.answers',
  cart: 'clara.cart',
  orders: 'clara.orders',
  wishlist: 'clara.wishlist',
  payments: 'clara.payments',
  appointments: 'clara.appointments',
  notifications: 'clara.notifications',
  reminders: 'clara.reminders',
  /** Daily reminders skipped for one day ("Just for today"): reminder id -> the day (yyyy-mm-dd). */
  remindersSkipped: 'clara.remindersSkipped',
  scans: 'clara.scans',
  preferences: 'clara.preferences',
  session: 'clara.session',
  /** Set when someone chose "Continue as guest": they use the app with everything kept on this phone, and no account. */
  guest: 'clara.guest',
  /** The last product catalogue fetched from the API, so the shop opens offline. */
  catalog: 'clara.catalog',
  questionnaire: 'clara.questionnaire',
  /** The plan the server saved for the signed-in person (its product ranking), so the routine shows it offline. */
  plan: 'clara.plan',
  /** What the AI read from the newest scan's photo ({ tag, reading }), sent back when that scan's plan is built again. */
  photoReading: 'clara.scan.photoReading',
  /** Which scan each plan built on this phone was built for: plan id -> scan tag ('' for no scan). */
  planScans: 'clara.plan.scans',
  /** The AI's photo problems for each scan it read, by scan tag (makeup, blur...), so the warning stays with that scan. */
  photoIssues: 'clara.scan.photoIssues',
  pendingConsents: 'clara.consents.pending',
  pendingOnboarding: 'clara.onboarding.pending',
  /** The account's questionnaire submission this phone's answers match, so answers changed on another phone come down. */
  answersSubmission: 'clara.answers.submission',
  /** Set while a Personal details change is saved on the phone but not yet on the account (the save was offline). */
  pendingProfile: 'clara.profile.pending',
  /** '1' when the person agreed that accepted scan photos may be kept to improve Clara's skin model. */
  trainingOptIn: 'clara.scan.trainingOptIn',
  /** Accepted scan photos waiting to be sent (no account or no network yet). */
  pendingScanPhotos: 'clara.scan.photos.pending',
  /** Scans deleted on this phone while offline, waiting to be deleted from the account. */
  pendingScanResultDeletes: 'clara.scan.results.deletes',
  /** The signed-in account's id, so photos kept at sign-out go back only to the same account. */
  accountId: 'clara.account.id',
  /** Scan photos kept on the phone at sign-out: { owner, files: { scanId: stored value } }. */
  parkedScanPhotos: 'clara.scan.photos.parked',
  /** Photos taken in the app for the profile, a doctor and a visit (file paths on this phone). */
  photos: 'clara.photos',
  /** Routine ticks and unticks the server has not heard about yet (offline when they were made). */
  pendingRoutineTicks: 'clara.routine.ticks.pending',
  /** Which server scan holds the kept photo of which scan on this phone (phone scan id -> server scan id). */
  scanPhotoLinks: 'clara.scan.photos.links',
  /** Server scans whose photo the person deleted, waiting to be deleted on the server (offline or signed out). */
  pendingScanDeletes: 'clara.scan.photos.deletes',
  // v3: nothing starts ticked. Older keys (a single list, then per-day ticks with three steps pre-ticked) are no longer read.
  routine: 'clara.routine.v3',
} as const;

/**
 * State that survives an app reload. It starts as `initial`, is replaced by the saved value once that has been read,
 * and every later change is written back. `ready` turns true after the first read, so callers can wait before
 * deciding anything (for example which screen to open). If storage is unavailable (the native module is missing until the
 * app is rebuilt) the state simply behaves like normal in-memory state.
 */
export function useStoredState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);
  // The value just read from storage: no need to write it straight back (it rewrote every key, the 500-product
  // catalogue included, on each launch).
  const justRead = useRef<unknown>(undefined);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(key);
        if (!cancelled && raw != null) {
          const parsed = JSON.parse(raw) as T;
          justRead.current = parsed;
          setValue(parsed);
        }
      } catch (error) {
        // Most often: the app was not rebuilt after AsyncStorage was added, so its native module is missing.
        console.warn(`[storage] could not read "${key}" - rebuild the app (npm run android / ios) so data is kept after a reload.`, error);
      } finally {
        if (!cancelled) {
          loaded.current = true;
          setReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key]);

  useEffect(() => {
    if (justRead.current !== undefined && value === justRead.current) {
      justRead.current = undefined;
      return;
    }
    justRead.current = undefined;
    if (loaded.current) {
      AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
    }
  }, [key, value]);

  // Web only: another tab of this browser changed the value. Without this, two open tabs overwrite each other's cart.
  const first = useRef(initial);
  useEffect(
    () =>
      onOtherTab(key, raw => {
        const next = raw == null ? first.current : (JSON.parse(raw) as T);
        justRead.current = next;
        setValue(next);
      }),
    [key],
  );

  return [value, setValue, ready];
}

/** Calls `changed` when another tab writes or removes `key`; returns the function that stops listening. */
export function onOtherTab(key: string, changed: (raw: string | null) => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const listener = (event: StorageEvent) => {
    if (event.storageArea !== window.localStorage || event.key !== key) {
      return;
    }
    try {
      changed(event.newValue);
    } catch {
      // Not a value this version can read: keep what this tab has.
    }
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

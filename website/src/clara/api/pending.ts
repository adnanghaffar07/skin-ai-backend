import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../store/storage';
import { ConsentPurpose, postConsent } from './endpoints';
import { apiLog } from './log';
import { getSession } from './session';

/**
 * Things the person already did on the phone that the server has not heard about yet: a camera permission given before
 * they had an account, or an onboarding form that could not be sent because the network dropped. They are kept on the
 * phone and sent the next time the app is signed in and online.
 */

/** The version of the privacy text a consent was given against. */
export const POLICY_VERSION = '2026-12-15';

type PendingConsent = { purpose: ConsentPurpose; granted: boolean; source: string };

const readConsents = async (): Promise<PendingConsent[]> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.pendingConsents);
    return raw ? (JSON.parse(raw) as PendingConsent[]) : [];
  } catch {
    return [];
  }
};
const writeConsents = (items: PendingConsent[]) => AsyncStorage.setItem(STORAGE_KEYS.pendingConsents, JSON.stringify(items)).catch(() => {});

/**
 * Changes to the waiting list happen one at a time: two decisions recorded together (the scan screen records the analysis
 * and the training choice at once) would otherwise both read the old list, and the second write would drop the first.
 */
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(task: () => Promise<T>): Promise<T> => {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
};

/** Tells the server about a privacy decision now, or keeps it for later when there is no account yet or no network. */
export function recordConsent(purpose: ConsentPurpose, granted: boolean, source: string) {
  return serial(() => recordConsentNow(purpose, granted, source));
}

async function recordConsentNow(purpose: ConsentPurpose, granted: boolean, source: string) {
  if (getSession()) {
    try {
      await postConsent({ purpose, policy_version: POLICY_VERSION, granted, source });
      return;
    } catch (error) {
      apiLog(`consent ${purpose} could not be sent, keeping it`, String(error));
    }
  }
  const items = await readConsents();
  await writeConsents([...items.filter(item => item.purpose !== purpose), { purpose, granted, source }]);
}

/** Decisions made on this phone that the server has not got yet (a guest's, or ones sent while offline). */
export async function pendingConsentDecisions(): Promise<Partial<Record<ConsentPurpose, boolean>>> {
  const decisions: Partial<Record<ConsentPurpose, boolean>> = {};
  (await readConsents()).forEach(item => {
    decisions[item.purpose] = item.granted;
  });
  return decisions;
}

export function flushConsents() {
  return serial(flushConsentsNow);
}

async function flushConsentsNow() {
  if (!getSession()) {
    return;
  }
  const items = await readConsents();
  if (!items.length) {
    return;
  }
  const left: PendingConsent[] = [];
  for (const item of items) {
    try {
      await postConsent({ purpose: item.purpose, policy_version: POLICY_VERSION, granted: item.granted, source: item.source });
    } catch {
      left.push(item);
    }
  }
  await writeConsents(left);
  apiLog('pending consents sent', { sent: items.length - left.length, left: left.length });
}

export const markOnboardingPending = () => AsyncStorage.setItem(STORAGE_KEYS.pendingOnboarding, '1').catch(() => {});
export const clearOnboardingPending = () => AsyncStorage.removeItem(STORAGE_KEYS.pendingOnboarding).catch(() => {});
export const isOnboardingPending = async () => (await AsyncStorage.getItem(STORAGE_KEYS.pendingOnboarding).catch(() => null)) === '1';

/** A Personal details change that could not be sent: the phone's copy wins until it has been sent. */
export const markProfilePending = () => AsyncStorage.setItem(STORAGE_KEYS.pendingProfile, '1').catch(() => {});
export const clearProfilePending = () => AsyncStorage.removeItem(STORAGE_KEYS.pendingProfile).catch(() => {});
export const isProfilePending = async () => (await AsyncStorage.getItem(STORAGE_KEYS.pendingProfile).catch(() => null)) === '1';

/** Forgets everything waiting to be sent (used at sign-out, so the next person's phone does not send it). */
export async function clearPending() {
  await AsyncStorage.removeItem(STORAGE_KEYS.pendingConsents).catch(() => {});
  await AsyncStorage.removeItem(STORAGE_KEYS.pendingOnboarding).catch(() => {});
  await AsyncStorage.removeItem(STORAGE_KEYS.pendingProfile).catch(() => {});
}

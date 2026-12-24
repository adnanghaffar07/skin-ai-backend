import { signInWithIdToken, signInWithPassword, signOutOfSupabase, signUpWithPassword, SocialProvider } from './auth';
import { track } from '../analytics/track';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_MARKET } from './config';
import { countryByName } from '../data/countries';
import { STORAGE_KEYS } from '../store/storage';
import { createRecommendation, FormAnswer, getMe, getOnboardingForm, getPreferences, Me, patchMe, postOnboardingForm, Preferences, putPreferences, type Recommendation } from './endpoints';
import { ApiError } from './errors';
import { apiLog } from './log';
import { askWhichAnswers, sameAnswers, mergeAnswers } from './answerChoice';
import { answersFromForm, buildOnboardingAnswers, fromServerCode, toServerCode } from './onboardingMap';
import { countryTag, planKey, preferencesKey } from './planKey';
import { getLatestQuestionnaire } from './questionnaire';
import { clearOnboardingPending, clearPending, flushConsents, isOnboardingPending, markOnboardingPending } from './pending';
import { latestStoredScan, type PhotoReading, TaggedScan, toServerScan } from './scanFindings';
import { uploadForAnalysis } from './scanPhotos';
import { signOutOfProviders } from '../auth/socialSignIn';
import { clearRoutineTicks, flushRoutineTicks } from './routineSync';
import { clearScanSync, latestAccountScan } from './scanSync';
import { unregisterFromPush } from '../push/push';
import { clearScanPhotos, sendScanDeletes } from './scanPhotos';

/** The account steps the screens need, each one a single call that does everything for that step. */

type Answers = Record<string, string[]>;

export type SignUpInput = {
  name: string;
  email: string;
  password: string;
  answers: Answers;
  tookScan: boolean;
  /** The Skin preferences goal ids (like "clearer-skin") that the questionnaire answers point to. */
  goalIds: string[];
  /** Ingredients chosen on Skin preferences before the account existed (for example as a guest). */
  avoidIds?: string[];
};

/** What a screen needs after the person is in: the profile from the server, plus what to put back on the phone. */
export type Restored = {
  me: Me;
  answers?: Answers;
  preferences?: { goals: string[]; sensitivities: string[] };
  /** The person chose the account's answers over this phone's: they replace the phone's. */
  useAccountAnswers?: boolean;
};

/** Remembers which account submission this phone's answers are (see accountAnswersIfChanged). */
async function noteAnswersSubmission(submissionId: string | null | undefined) {
  if (submissionId) {
    await AsyncStorage.setItem(STORAGE_KEYS.answersSubmission, submissionId).catch(() => {});
  }
}

/**
 * The account's answers when they were changed on another phone since this one last matched them, or null. The account
 * is the latest copy, unless this phone has answers it could not send yet (those win and are sent instead). Before,
 * answers changed on Android never reached the iPhone, so Profile and the plan showed different concerns (QA).
 */
export async function accountAnswersIfChanged(me: Me, local: Record<string, string[]>): Promise<Record<string, string[]> | null> {
  const submissionId = me.onboarding.status === 'completed' ? me.onboarding.submission_id : null;
  if (!submissionId || (await isOnboardingPending())) {
    return null;
  }
  const seen = await AsyncStorage.getItem(STORAGE_KEYS.answersSubmission).catch(() => null);
  if (seen === submissionId) {
    return null;
  }
  const account = answersFromForm((await getOnboardingForm()).answers, getLatestQuestionnaire());
  await noteAnswersSubmission(submissionId);
  return Object.keys(account).length > 0 && !sameAnswers(account, local) ? account : null;
}

/** Sends the answers to the server. A failure is remembered so the next start tries again. */
export async function sendOnboarding(answers: Answers, tookScan: boolean, goalIds: string[], avoidIds: string[] = []) {
  const form: FormAnswer[] = buildOnboardingAnswers(answers, tookScan, getLatestQuestionnaire());
  try {
    const { submission_id: submissionId } = await postOnboardingForm(form);
    await noteAnswersSubmission(submissionId);
    await putPreferences({ goal_codes: goalIds.map(toServerCode), avoid_codes: avoidIds.map(toServerCode) });
    await clearOnboardingPending();
    await savePlan(submissionId);
    return true;
  } catch (error) {
    apiLog('onboarding could not be sent, will retry', String(error));
    await markOnboardingPending();
    return false;
  }
}

/** The country the person chose on Personal details (optional), from the saved user. */
async function savedCountry(): Promise<string | undefined> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.user);
    const country = raw ? (JSON.parse(raw) as { country?: unknown } | null)?.country : undefined;
    return typeof country === 'string' && country.trim() ? country.trim() : undefined;
  } catch {
    return undefined;
  }
}

type PlanListener = () => void;
const planListeners = new Set<PlanListener>();

/**
 * Called after the server built a plan or returned a saved one, so the routine can read the latest straight away. It
 * carries no plan: a replayed request returns the plan it first built, which may be older than the latest.
 */
export function onPlanSaved(listener: PlanListener) {
  planListeners.add(listener);
  return () => {
    planListeners.delete(listener);
  };
}

/**
 * Asks the server to build and keep the plan and routine for these answers, with the newest face scan's findings when
 * there is one. The key ties the plan to this submission (and scan), so sending the same again does not build another.
 * A failure is only logged: the app's own picks still show.
 */
/** Remembers what the AI read from this scan's photo (only the newest scan's), for later rebuilds of its plan. */
/** How many scans' AI readings are kept on the phone (for "What changed" and for rebuilding a scan's plan). */
const READINGS_KEPT = 12;

/** The AI's readings of earlier scans' photos, by scan tag, oldest first. Reads the older one-scan format too. */
async function readingStore(): Promise<Record<string, PhotoReading>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.photoReading);
    const saved = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    if (!saved || typeof saved !== 'object') {
      return {};
    }
    if (typeof saved.tag === 'string' && saved.reading) {
      return { [saved.tag]: saved.reading as PhotoReading };
    }
    return saved as Record<string, PhotoReading>;
  } catch {
    return {};
  }
}

async function keepPhotoReading(tag: string, plan: Recommendation) {
  const results = plan.scan_results ?? [];
  if (!results.length) {
    return;
  }
  const reading: PhotoReading = {
    scan_results: results,
    refer_to_professional: !!plan.safety?.refer_to_professional,
    reason: plan.safety?.reason ?? null,
  };
  const store = await readingStore();
  delete store[tag];
  store[tag] = reading;
  const kept = Object.fromEntries(Object.entries(store).slice(-READINGS_KEPT));
  await AsyncStorage.setItem(STORAGE_KEYS.photoReading, JSON.stringify(kept)).catch(() => {});
}

/** The AI's earlier reading of this scan's photo, or null when it has none (never read, or too old to be kept). */
async function photoReadingFor(tag: string): Promise<PhotoReading | null> {
  const reading = (await readingStore())[tag];
  return reading?.scan_results?.length ? reading : null;
}

/** Remembers the AI's photo problems for this scan, so its warning stays after the plan is rebuilt without the photo. */
async function keepPhotoIssues(tag: string, plan: Recommendation) {
  const issues = plan.photo_issues ?? [];
  if (!issues.length) {
    return;
  }
  const store = await scanPhotoIssues();
  delete store[tag];
  store[tag] = issues;
  const kept = Object.fromEntries(Object.entries(store).slice(-READINGS_KEPT));
  await AsyncStorage.setItem(STORAGE_KEYS.photoIssues, JSON.stringify(kept)).catch(() => {});
}

/** The AI's photo problems for each scan it read: scan tag -> codes. */
export async function scanPhotoIssues(): Promise<Record<string, string[]>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.photoIssues);
    const saved = raw ? (JSON.parse(raw) as unknown) : null;
    return saved && typeof saved === 'object' ? (saved as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

const PLAN_SCANS_KEPT = 12;

/** Notes which scan a plan was built for, so its AI findings are never shown on another scan (see aiForScan). */
async function notePlanScan(planId: string, tag: string) {
  const store = await planScans();
  delete store[planId];
  store[planId] = tag;
  const kept = Object.fromEntries(Object.entries(store).slice(-PLAN_SCANS_KEPT));
  await AsyncStorage.setItem(STORAGE_KEYS.planScans, JSON.stringify(kept)).catch(() => {});
}

/** Which scan each plan built on this phone was for: plan id -> scan tag ('' when built without a scan). */
export async function planScans(): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.planScans);
    const saved = raw ? (JSON.parse(raw) as unknown) : null;
    return saved && typeof saved === 'object' ? (saved as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** Every kept AI reading, by scan tag (see scanTag). */
export async function photoReadings(): Promise<Record<string, PhotoReading>> {
  return readingStore();
}

/**
 * The newer of the phone's and the account's newest scan. Signing in on a phone that still held an older scan built the
 * plan from that old scan, so the account's newest scan (taken on another phone) lost its findings everywhere (QA).
 */
export function newerScan(phone: TaggedScan | null, account: TaggedScan | null): TaggedScan | null {
  if (!phone || !account) {
    return phone ?? account;
  }
  return account.scan.captured_at > phone.scan.captured_at ? account : phone;
}

async function savePlan(submissionId: string, key = `plan-${submissionId}`, scan?: TaggedScan | null, countryNow?: string) {
  try {
    // The newer of the phone's newest scan and the account's (a phone just signed in has not downloaded its history yet).
    const fromAccount = async () => {
      const found = await latestAccountScan();
      return found ? toServerScan(found.analysis, found.id) : null;
    };
    const latest = scan === undefined ? newerScan(await latestStoredScan(), await fromAccount()) : scan;
    // A country just chosen is passed in: the saved copy is written a moment after the screen saves it.
    const country = countryNow === undefined ? await savedCountry() : countryNow.trim() || undefined;
    // A scan just made sends its photo too, so the AI reads every skin issue on it, not only what the phone measured.
    const photoKey = latest?.photo ? await uploadForAnalysis(latest.photo.uri, latest.photo.rotation) : null;
    // The country is part of the key, so choosing another one builds a new plan instead of returning the saved one.
    // "auto" when no country is chosen (the server uses the connection's), so going back to automatic builds a new plan too.
    // A plan read from the photo is a different plan from one read from the phone's numbers alone ("p" in the key).
    // The photo is deleted after its one reading: building this scan's plan again sends that reading back instead, so
    // the findings, the doctor advice and the products stay true to the photo (after new goals, say).
    const reading = latest && !photoKey ? await photoReadingFor(latest.tag) : null;
    const marker = photoKey ? 'p' : reading ? 'r' : '';
    const fullKey = planKey(`${latest ? `${key}-s${latest.tag}${marker}` : key}-c${country ? countryTag(country) : 'auto'}`);
    const scanToSend = latest && photoKey ? { ...latest.scan, photo_key: photoKey } : latest && reading ? { ...latest.scan, photo_reading: reading } : latest?.scan;
    const plan = await createRecommendation(submissionId, DEFAULT_MARKET, fullKey, scanToSend, countryByName(country)?.code);
    if (latest && photoKey) {
      await keepPhotoReading(latest.tag, plan);
      await keepPhotoIssues(latest.tag, plan);
    }
    await notePlanScan(plan.id, latest?.tag ?? '');
    planListeners.forEach(listener => listener());
    track('first_routine_saved');
  } catch (error) {
    apiLog('plan could not be saved on the server', String(error));
  }
}

/**
 * Builds the plan again after the person changed their goals or ingredients to avoid, or after a new face scan (the
 * server reads all of them when it builds one). Needs saved answers; without them there is nothing to build from yet.
 * `scan` is the scan just made; by default the newest one saved on the phone is used.
 */
export async function rebuildPlan(goalIds: string[], avoidIds: string[], scan?: TaggedScan | null, country?: string) {
  try {
    const me = await getMe();
    const submissionId = me.onboarding.status === 'completed' ? me.onboarding.submission_id : null;
    if (submissionId) {
      await savePlan(submissionId, `plan-${submissionId}-${preferencesKey(goalIds.map(toServerCode), avoidIds.map(toServerCode))}`, scan, country);
    }
  } catch (error) {
    apiLog('plan could not be rebuilt', String(error));
  }
}

/** Creates the account, then sends the profile name, the questionnaire and the goals. */
export async function register(input: SignUpInput): Promise<{ needsConfirmation: boolean }> {
  const { session } = await signUpWithPassword(input.email, input.password, input.name);
  if (!session) {
    return { needsConfirmation: true };
  }
  // The very first call creates the person on the server; the rest of the setup is best effort and is retried later.
  try {
    await getMe();
    await patchMe({ display_name: input.name.trim() });
  } catch (error) {
    apiLog('profile setup after sign-up failed', String(error));
  }
  // Someone who skipped the questionnaire has nothing to send yet.
  if (Object.keys(input.answers).length > 0) {
    await sendOnboarding(input.answers, input.tookScan, input.goalIds, input.avoidIds);
  }
  await flushConsents();
  return { needsConfirmation: false };
}

const goalIdsOf = (preferences: Preferences) => preferences.goal_codes.map(fromServerCode);
const sensitivityIdsOf = (preferences: Preferences) => preferences.avoid_codes.map(fromServerCode);

type LocalProfile = { answers: Answers; tookScan: boolean; goalIds: string[]; avoidIds?: string[] };

/** Signs in and reads back what the server knows, so a new phone gets the person's profile and answers. */
export async function login(email: string, password: string, local?: LocalProfile): Promise<Restored> {
  await signInWithPassword(email, password);
  return afterSignIn(local);
}

/**
 * Signs in with Google or Apple (creating the account the first time), then does what an email sign-in does. `name` is
 * what the provider gave (Apple gives it only on the very first sign-in); it fills an empty profile name.
 */
export async function socialLogin(provider: SocialProvider, idToken: string, nonce: string | undefined, name: string | undefined, local?: LocalProfile): Promise<Restored> {
  await signInWithIdToken(provider, idToken, nonce);
  if (name?.trim()) {
    try {
      const me = await getMe();
      if (!me.display_name) {
        await patchMe({ display_name: name.trim() });
      }
    } catch (error) {
      apiLog('profile name after social sign-in failed', String(error));
    }
  }
  return afterSignIn(local);
}

/** Everything after the session exists: send what the phone has, or read back what the account has. */
async function afterSignIn(local?: LocalProfile): Promise<Restored> {
  const me = await getMe();
  await flushConsents();
  const restored: Restored = { me };
  let serverPreferences: Preferences | null = null;
  try {
    serverPreferences = await getPreferences();
  } catch (error) {
    apiLog('preferences could not be read', String(error));
  }
  // Answers on the phone were made here since the last sign-out (signing out clears them), so they are the person's
  // latest: send them, which also builds the plan for them. This covers confirming the email after signing up, and
  // answering the questions again before signing in. Ingredients to avoid saved on the account are kept unless this
  // phone has its own.
  // The account already has answers and this phone has different ones: ask which to keep, never replace silently.
  let keepPhone = !!local && Object.keys(local.answers).length > 0;
  let accountAnswers: Record<string, string[]> = {};
  if (keepPhone && local && me.onboarding.status === 'completed') {
    try {
      accountAnswers = answersFromForm((await getOnboardingForm()).answers, getLatestQuestionnaire());
      if (Object.keys(accountAnswers).length > 0 && !sameAnswers(accountAnswers, local.answers)) {
        if ((await askWhichAnswers()) === 'account') {
          keepPhone = false;
          restored.answers = accountAnswers;
          restored.useAccountAnswers = true;
          if (me.onboarding.submission_id) {
            await savePlan(me.onboarding.submission_id);
          }
        }
      }
    } catch (error) {
      apiLog('account answers could not be compared', String(error));
    }
  }
  if (keepPhone && local) {
    const avoidIds = local.avoidIds?.length ? local.avoidIds : serverPreferences ? sensitivityIdsOf(serverPreferences) : [];
    // The phone's answers win where it has them; a question it left unanswered keeps the account's answer, so a
    // half-finished questionnaire on the phone never wipes the account's concerns, goal or budget.
    const merged = mergeAnswers(accountAnswers, local.answers);
    if (Object.keys(merged).length > Object.keys(local.answers).length) {
      restored.answers = merged;
      restored.useAccountAnswers = true;
    }
    await sendOnboarding(merged, local.tookScan, local.goalIds, avoidIds);
  } else if (!restored.useAccountAnswers && me.onboarding.status === 'completed') {
    // Answers saved before plans existed (or a plan that failed after sign-up) have no plan yet. The request is keyed
    // by the submission, so when the plan already exists the server just returns it.
    if (me.onboarding.submission_id) {
      await savePlan(me.onboarding.submission_id);
    }
    try {
      restored.answers = answersFromForm((await getOnboardingForm()).answers, getLatestQuestionnaire());
    } catch (error) {
      apiLog('onboarding answers could not be read', String(error));
    }
  }
  try {
    const preferences = await getPreferences();
    if (preferences.goal_codes.length || preferences.avoid_codes.length) {
      restored.preferences = { goals: goalIdsOf(preferences), sensitivities: sensitivityIdsOf(preferences) };
    }
  } catch (error) {
    apiLog('preferences could not be read', String(error));
  }
  return restored;
}

export async function logout() {
  // Photo deletions the person asked for go out while the session still works.
  await sendScanDeletes();
  await flushRoutineTicks();
  // This phone stops getting the account's cart and stock notifications (needs the session, so before signing out).
  await unregisterFromPush();
  await signOutOfSupabase();
  await signOutOfProviders();
  await clearPending();
  await clearScanPhotos();
  await clearRoutineTicks();
  await clearScanSync();
}

export const isOfflineError = (error: unknown) => error instanceof ApiError && error.isNetwork;

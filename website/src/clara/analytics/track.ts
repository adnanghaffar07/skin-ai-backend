import AsyncStorage from '@react-native-async-storage/async-storage';
import { APP_VERSION, USING_LOCAL_BACKEND } from '../api/config';
import { api } from '../api/http';
import { ApiError } from '../api/errors';
import { apiLog } from '../api/log';

/**
 * Web copy of the app's analytics/track.ts: keep the two alike. What people do in the web app, sent to Clara's own API for the team's Activity page (nothing in the app
 * talks to a third-party tracker; the server may pass a reduced copy to Google Analytics, see shareUsage): the 13 events
 * from the onboarding spec, then screens, shop, cart and checkout. Each install gets a random id, and events are linked to
 * an account only while someone is signed in. Never send search words, answers, diary text, addresses or card details.
 * The server refuses a whole batch that has a name it does not know, so a new name goes live there first.
 */
export type EventName =
  | 'onboarding_started'
  | 'question_answered'
  | 'questionnaire_completed'
  | 'scan_consent'
  | 'scan_completed'
  | 'preview_viewed'
  | 'registration_started'
  | 'registration_completed'
  | 'guest_continued'
  | 'first_routine_saved'
  | 'first_product_viewed'
  | 'first_purchase'
  | 'first_diary_entry'
  | 'app_opened'
  | 'app_left'
  | 'screen_viewed'
  | 'product_viewed'
  | 'search_used'
  | 'wishlist_added'
  | 'wishlist_removed'
  | 'cart_added'
  | 'cart_removed'
  | 'checkout_started'
  | 'payment_started'
  | 'payment_failed'
  | 'order_paid';

type Properties = Record<string, string | number | boolean>;
type Event = { id: string; name: EventName; occurred_at: string; properties?: Properties };

/** Kept apart from the app's other storage keys so signing out does not reset the install id. */
const KEY = 'clara.analytics';
/** What is not sent yet, kept for when the app is closed first (offline, or straight after leaving it). */
const QUEUE_KEY = 'clara.analytics.queue';
const BATCH = 50;
const MAX_QUEUE = 200;
const DELAY_MS = 4000;

/** 'off' once someone turned the switch off. Kept here, apart from the app's other keys, so signing out never undoes it. */
const SHARE_KEY = 'clara.analytics.share';

/** The "Share app usage" switch: whether the server may pass a copy of shopping and general use to Google Analytics. */
export async function readShareUsage(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(SHARE_KEY)) !== 'off';
  } catch {
    // Not readable: someone may have said no, so do not share.
    return false;
  }
}
export const saveShareUsage = (on: boolean) => AsyncStorage.setItem(SHARE_KEY, on ? 'on' : 'off');

/** When this visit began, in seconds: how events of one visit are kept together. */
let sessionId = Math.floor(Date.now() / 1000);

type Stored = { id: string; sent: EventName[] };

/** A random version-4 UUID. Not secret, so Math.random is enough. */
const randomId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const value = Math.floor(Math.random() * 16);
    return (char === 'x' ? value : 8 + (value % 4)).toString(16);
  });

/** The browser and the kind of computer or phone, e.g. "Safari on iPhone": enough to know what to test, not who it is. */
export function describeBrowser(agent: string, touchPoints = 0): { device: string; system: string } {
  // An iPad says it is a Mac; only the iPad has a touch screen.
  const iPad = /iPad/.test(agent) || (/Macintosh/.test(agent) && touchPoints > 1);
  const [machine, system] = iPad
    ? ['iPad', 'iOS']
    : /iPhone|iPod/.test(agent)
      ? ['iPhone', 'iOS']
      : /Android/.test(agent)
        ? [/Mobile/.test(agent) ? 'Android' : 'Android tablet', 'Android']
        : /Windows/.test(agent)
          ? ['Windows', 'Windows']
          : /CrOS/.test(agent)
            ? ['Chromebook', 'ChromeOS']
            : /Macintosh/.test(agent)
              ? ['Mac', 'macOS']
              : /Linux/.test(agent)
                ? ['Linux', 'Linux']
                : ['another device', 'Other'];
  // Order matters: Edge, Opera and Samsung also call themselves Chrome, and Chrome calls itself Safari.
  const names: [RegExp, string][] = [
    [/Edg(e|A|iOS)?\//, 'Edge'],
    [/OPR\//, 'Opera'],
    [/SamsungBrowser\//, 'Samsung Internet'],
    [/Firefox\/|FxiOS\//, 'Firefox'],
    [/Chrome\/|CriOS\//, 'Chrome'],
    [/Safari\//, 'Safari'],
  ];
  return { device: `${names.find(([pattern]) => pattern.test(agent))?.[1] ?? 'Browser'} on ${machine}`, system };
}

const browser = typeof navigator === 'undefined' ? { device: '', system: '' } : describeBrowser(navigator.userAgent, navigator.maxTouchPoints);

/** Development, the demo (its people and orders are made up) and robots are never customers, so they are not counted. */
const NOT_A_CUSTOMER = __DEV__ || USING_LOCAL_BACKEND || typeof window === 'undefined' || navigator.webdriver === true || /bot|crawl|spider|headless/i.test(navigator.userAgent);

let stored: Promise<Stored> | null = null;
function load(): Promise<Stored> {
  if (!stored) {
    stored = AsyncStorage.getItem(KEY)
      .then(text => (text ? (JSON.parse(text) as Stored) : null))
      .catch(() => null)
      .then(saved => {
        const value = saved?.id ? saved : { id: randomId(), sent: [] };
        if (!saved?.id) {
          AsyncStorage.setItem(KEY, JSON.stringify(value)).catch(() => {});
        }
        return value;
      });
  }
  return stored;
}

const queue: Event[] = [];
/** On its way to the server. Kept with the queue when saving, in case the app is closed before the answer. */
let inFlight: Event[] = [];
/** Whether the phone's storage may hold a queue, so an empty one is not written over and over. */
let savedQueue = false;

/** Sending the same event twice is harmless: the server keeps one per id. */
function saveQueue() {
  const waiting = [...inFlight, ...queue].slice(0, MAX_QUEUE);
  if (waiting.length === 0 && !savedQueue) {
    return;
  }
  savedQueue = waiting.length > 0;
  (waiting.length > 0 ? AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(waiting)) : AsyncStorage.removeItem(QUEUE_KEY)).catch(() => {});
}

let timer: ReturnType<typeof setTimeout> | null = null;
let sending = false;

async function flush() {
  timer = null;
  if (sending || queue.length === 0) {
    return;
  }
  sending = true;
  const batch = queue.splice(0, BATCH);
  inFlight = batch;
  try {
    const { id } = await load();
    await api('/events', {
      method: 'POST',
      auth: 'optional',
      body: {
        anonymous_id: id,
        platform: 'web',
        os_version: browser.system || undefined,
        app_version: APP_VERSION,
        device: browser.device || undefined,
        session_id: sessionId,
        share_usage: await readShareUsage(),
        sent_at: new Date().toISOString(),
        locale: Intl.DateTimeFormat().resolvedOptions().locale,
        events: batch,
      },
    });
  } catch (error) {
    // Offline or the server is busy: keep them for the next try, but never let the queue grow without limit. A batch
    // the server turned down (4xx, other than "too many requests") would be turned down again, so it is dropped instead of retried forever.
    const retryable = !(error instanceof ApiError) || error.isNetwork || error.status >= 500 || error.status === 429;
    if (retryable) {
      queue.unshift(...batch);
      queue.splice(MAX_QUEUE);
    }
    apiLog('analytics not sent yet', String(error));
  } finally {
    sending = false;
    inFlight = [];
    if (savedQueue) {
      saveQueue();
    }
    if (queue.length > 0 && !timer) {
      timer = setTimeout(flush, DELAY_MS * 4);
    }
  }
}

/** Records one event. Never throws and never waits: analytics must not slow the app or break a screen. */
export function track(name: EventName, properties?: Properties) {
  if (NOT_A_CUSTOMER) {
    return;
  }
  if (name === 'app_opened') {
    sessionId = Math.floor(Date.now() / 1000);
  }
  const event: Event = { id: randomId(), name, occurred_at: new Date().toISOString(), ...(properties ? { properties } : {}) };
  (async () => {
    if (name.startsWith('first_')) {
      const state = await load();
      if (state.sent.includes(name)) {
        return;
      }
      state.sent.push(name);
      AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
    }
    queue.push(event);
    queue.splice(MAX_QUEUE);
    if (queue.length >= BATCH) {
      flush();
    } else if (!timer) {
      timer = setTimeout(flush, DELAY_MS);
    }
  })().catch(() => {});
}

/** Sends what is waiting and keeps a copy on the phone: for when the app is left, where it may be closed at any moment. */
export function sendNow() {
  flush();
  saveQueue();
}

// What was still waiting when the app was last closed.
if (!NOT_A_CUSTOMER) {
  AsyncStorage.getItem(QUEUE_KEY)
    .then(text => {
      const waiting = text ? (JSON.parse(text) as Event[]) : [];
      if (waiting.length > 0) {
        savedQueue = true;
        queue.unshift(...waiting);
        queue.splice(MAX_QUEUE);
        if (!timer) {
          timer = setTimeout(flush, DELAY_MS);
        }
      }
    })
    .catch(() => {});
}

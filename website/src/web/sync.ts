'use client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { rememberAccount, unparkScanPhotos } from '@/clara/analysis/parkedPhotos';
import { accountAnswersIfChanged, sendOnboarding } from '@/clara/api/account';
import { USING_LOCAL_BACKEND } from '@/clara/api/config';
import { getMe, patchMe } from '@/clara/api/endpoints';
import { api } from '@/clara/api/http';
import { apiLog } from '@/clara/api/log';
import { clearProfilePending, flushConsents, isOnboardingPending, isProfilePending } from '@/clara/api/pending';
import { syncRoutineDay } from '@/clara/api/routineSync';
import { flushScanPhotos } from '@/clara/api/scanPhotos';
import { syncScans } from '@/clara/api/scanSync';
import { getSession, loadSession } from '@/clara/api/session';
import { useCatalog } from '@/clara/store/CatalogContext';
import { usePlan } from '@/clara/store/PlanContext';
import { useAnswers } from '@/clara/store/AnswersContext';
import { MAX_QTY, useCart } from '@/clara/store/CartContext';
import { usePreferences } from '@/clara/store/PreferencesContext';
import { useRoutine } from '@/clara/store/RoutineContext';
import { useScans } from '@/clara/store/ScansContext';
import { useUser } from '@/clara/store/UserContext';
import { useWishlist } from '@/clara/store/WishlistContext';
import { todayKey } from '@/clara/utils/dates';
import { DEMO_PHOTOS } from './localBackend/demoScan';

/**
 * Keeps a signed-in person's data in step with their account. It sits with the stores, above the pages: the app's tabs
 * stay mounted while a website page does not, and starting again on every page would undo a change made a moment ago.
 */
export function AccountSync() {
  useAccountSync();
  useSavedListsSync();
  usePlanProducts();
  return null;
}

/** Coming back to the tab syncs again, but not more often than this. */
const FOREGROUND_SYNC_MS = 2 * 60 * 1000;

function useSyncState() {
  const { answers, replace: replaceAnswers, ready: answersReady } = useAnswers();
  const { scans, merge: mergeScans, ready: scansReady } = useScans();
  const { goals, sensitivities } = usePreferences();
  const { doneOn, merge: mergeTicks } = useRoutine();
  const { update, user, ready: userReady } = useUser();
  return { answers, replaceAnswers, scans, mergeScans, goals, sensitivities, doneOn, mergeTicks, update, user, ready: answersReady && scansReady && userReady };
}
type SyncState = ReturnType<typeof useSyncState>;

/**
 * The app's hooks/useAccountSync.ts: at sign-in, on opening the site and on coming back to the tab, sends what the server
 * has not heard yet (privacy choices, the questionnaire, details, scan photos, routine ticks) and brings down what
 * changed on another device.
 */
function useAccountSync() {
  const state = useSyncState();
  const latest = useRef(state);
  latest.current = state;
  const account = state.ready ? state.user?.email.toLowerCase() ?? null : null;
  const running = useRef(false);
  const lastRun = useRef(0);
  useEffect(() => {
    if (!account) return undefined;
    const run = async () => {
      await loadSession();
      if (!getSession() || running.current) return;
      running.current = true;
      lastRun.current = Date.now();
      try {
        await syncAccount(latest);
      } catch (error) {
        // Best effort: it runs again at the next sign-in or return to the tab.
        apiLog('account sync stopped', String(error));
      } finally {
        running.current = false;
      }
    };
    run();
    const subscription = AppState.addEventListener('change', now => {
      if (now === 'active' && Date.now() - lastRun.current > FOREGROUND_SYNC_MS) run();
    });
    return () => subscription.remove();
  }, [account]);
}

async function syncAccount(latest: { current: SyncState }) {
  const account = latest.current.user?.email;
  // Someone who signs out while this runs must not get the previous person's data put back.
  const left = () => !getSession() || latest.current.user?.email !== account;
  const me = await getMe().catch(() => null);
  if (left()) return;
  if (me) {
    // The account's copy is the latest, unless a change saved here could not be sent yet: that one is sent now.
    const { user, update, answers, replaceAnswers } = latest.current;
    const pendingHere = await isProfilePending();
    if (pendingHere && user) {
      await patchMe({
        ...(user.birthday ? { birth_date: user.birthday } : {}),
        ...(user.state ? { state_province: user.state } : {}),
        ...(user.address ? { address_line: user.address } : {}),
      })
        .then(() => clearProfilePending())
        .catch(() => {});
    }
    if (left()) return;
    const take = (mine: string | undefined, theirs: string | null | undefined) => !!theirs && (!pendingHere || !mine);
    update({
      avatarUrl: me.avatar_url ?? undefined,
      ...(take(user?.birthday, me.birth_date) ? { birthday: me.birth_date! } : {}),
      ...(take(user?.state, me.state_province) ? { state: me.state_province! } : {}),
      ...(take(user?.address, me.address_line) ? { address: me.address_line! } : {}),
    });
    rememberAccount(me.id);
    const fromAccount = await accountAnswersIfChanged(me, answers).catch(() => null);
    if (left()) return;
    if (fromAccount) replaceAnswers(fromAccount);
  }
  await flushConsents();
  const { answers, scans, goals, sensitivities } = latest.current;
  if (Object.keys(answers).length > 0 && (await isOnboardingPending())) await sendOnboarding(answers, scans.length > 0, goals, sensitivities);
  // After consents and the questionnaire, which a scan on the server needs.
  await flushScanPhotos();
  const fetched = await syncScans(latest.current.scans);
  const restored = me ? await unparkScanPhotos(me.id, fetched) : fetched;
  if (left()) return;
  // Demo mode: the demo account's own scan comes with its bundled photo.
  latest.current.mergeScans(restored.map(scan => (USING_LOCAL_BACKEND && DEMO_PHOTOS[scan.id] ? { ...scan, photoUri: DEMO_PHOTOS[scan.id] } : scan)));
  const day = todayKey();
  const ticked = await syncRoutineDay(day, latest.current.doneOn(day));
  if (!left()) latest.current.mergeTicks(ticked, day);
}

// ---------------------------------------------------------------------------------------------------------------------

/** The AI adds products it finds to the catalogue, so a new plan can hold some this browser has not loaded: it loads them once. */
function usePlanProducts() {
  const { plan } = usePlan();
  const { status, find, reload } = useCatalog();
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!plan || status === 'loading' || asked.current === plan.id) return;
    if (plan.products.some(item => !find(item.product_id))) {
      asked.current = plan.id;
      reload();
    }
  }, [plan, status, find, reload]);
}

type Saved = { wishlist: string[]; cart: { product_id: string; quantity: number }[] };

/** How long to wait after a change before saving, so a run of taps (quantity up, up, up) is one request. */
const SAVE_DELAY_MS = 1200;
/** The account whose cart or wishlist changed here and has not been saved yet. */
const UNSAVED_KEY = 'clara.saved.unsent';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The app's hooks/useSavedListsSync.ts: the wishlist and cart follow a signed-in person to their phone and back. The
 * account's lists are added to this browser's once, then every change is saved. A page can be closed or reloaded before
 * a change is saved, so that is noted: next time this browser's lists are sent instead of bringing back what was removed.
 */
function useSavedListsSync() {
  const { user, ready: userReady } = useUser();
  const wishlist = useWishlist();
  const cart = useCart();
  const ready = !USING_LOCAL_BACKEND && userReady && wishlist.ready && cart.ready;
  const account = ready ? user?.email.toLowerCase() ?? null : null;
  const [merged, setMerged] = useState<string | null>(null);
  /** What the account holds, as far as this browser knows. */
  const onAccount = useRef<string | null>(null);
  const latest = useRef({ wishlist, cart });
  latest.current = { wishlist, cart };

  useEffect(() => {
    setMerged(null);
    onAccount.current = null;
    if (!account) return undefined;
    let live = true;
    (async () => {
      await loadSession();
      if (!getSession()) return;
      if ((await AsyncStorage.getItem(UNSAVED_KEY)) !== account) {
        try {
          const saved = await api<Saved>('/me/saved');
          if (!live) return;
          const theirs: Saved = { wishlist: Array.isArray(saved?.wishlist) ? saved.wishlist : [], cart: Array.isArray(saved?.cart) ? saved.cart : [] };
          onAccount.current = JSON.stringify(bodyOf(theirs.wishlist, theirs.cart.map(line => ({ id: line.product_id, qty: line.quantity }))));
          latest.current.wishlist.merge(theirs.wishlist);
          latest.current.cart.merge(theirs.cart.map(line => ({ id: line.product_id, qty: line.quantity })));
        } catch (error) {
          // Later changes are still saved; they replace the lists on the account, as in the app.
          apiLog('saved lists could not be read', String(error));
        }
      }
      if (live) setMerged(account);
    })();
    return () => {
      live = false;
    };
  }, [account]);

  const { ids } = wishlist;
  const { items } = cart;
  useEffect(() => {
    if (!account || merged !== account || !getSession()) return undefined;
    const body = bodyOf(ids, items);
    const text = JSON.stringify(body);
    if (text === onAccount.current) {
      AsyncStorage.removeItem(UNSAVED_KEY);
      return undefined;
    }
    AsyncStorage.setItem(UNSAVED_KEY, account);
    const timer = setTimeout(() => {
      if (!getSession()) return;
      api('/me/saved', { method: 'PUT', body })
        .then(() => {
          onAccount.current = text;
          if (JSON.stringify(bodyOf(latest.current.wishlist.ids, latest.current.cart.items)) === text) AsyncStorage.removeItem(UNSAVED_KEY);
        })
        .catch(error => apiLog('saved lists could not be saved', String(error)));
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [account, merged, ids, items]);
}

/** Product ids from the catalogue are UUIDs; anything else (an old sample id) is not sent. */
const bodyOf = (ids: string[], items: { id: string; qty: number }[]): Saved => ({
  wishlist: ids.filter(id => UUID.test(id)).slice(0, 200),
  cart: items
    .filter(item => UUID.test(item.id))
    .slice(0, 50)
    .map(item => ({ product_id: item.id, quantity: Math.min(MAX_QTY, Math.max(1, item.qty)) })),
});

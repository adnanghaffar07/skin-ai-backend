'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';
import { getSession } from '@/clara/api/session';
import { useUser } from '@/clara/store/UserContext';
import { routes } from './routes';
import type { Restored } from '@/clara/api/account';
import { useAnswers } from '@/clara/store/AnswersContext';
import { usePreferences } from '@/clara/store/PreferencesContext';
import { useScans } from '@/clara/store/ScansContext';
import { showAlert } from '@/clara/components/common/AppAlert';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { logout } from '@/clara/api/account';
import { parkScanPhotos } from '@/clara/analysis/parkedPhotos';
import { clearShelfCache } from '@/clara/hooks/useShelf';
import { removeAccountValues } from '@/clara/store/accountStorage';
import { useCart } from '@/clara/store/CartContext';
import { usePhotos } from '@/clara/store/PhotosContext';
import { STORAGE_KEYS } from '@/clara/store/storage';
import { useWishlist } from '@/clara/store/WishlistContext';
import { USING_LOCAL_BACKEND } from '@/clara/api/config';
import { DEMO_EMAIL } from './localBackend';
import { getOnboardingForm } from '@/clara/api/endpoints';
import { answersFromForm } from '@/clara/api/onboardingMap';
import { getLatestQuestionnaire } from '@/clara/api/questionnaire';
import { mergeAnswers } from '@/clara/api/answerChoice';

/**
 * Where the scan screens lead once they are done (the app's navigation/leaveScanFlow.ts). Someone signed in, or already
 * a guest, goes back into the app; someone new sees their skin-profile preview first.
 */
export function useLeaveScanFlow() {
  const router = useRouter();
  const { guest } = useUser();
  return useCallback(() => {
    if (getSession() || guest) router.replace(routes.progress);
    else router.replace(routes.profilePreview);
  }, [router, guest]);
}

/** Today's date as the app keys it (YYYY-MM-DD, the person's own day). */
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ---------------------------------------------------------------------------------------------------------------------
// Sign-in (the app's hooks/useSignInFlow.ts)


/**
 * What every way of signing in does at the end: hand the server what this browser has, take back what the account has,
 * and open the app.
 */
export function useSignInFlow() {
  const router = useRouter();
  const { signIn: saveSession, update } = useUser();
  const { answers, replace: replaceAnswers } = useAnswers();
  const preferences = usePreferences();
  const { scans } = useScans();
  const local = { answers, tookScan: scans.length > 0, goalIds: preferences.goals, avoidIds: preferences.sensitivities };

  const finish = useCallback(
    ({ me, answers: serverAnswers, preferences: serverPreferences, useAccountAnswers }: Restored, fallbackEmail = '') => {
      saveSession(me.email || fallbackEmail, me.display_name ?? undefined);
      update({ birthday: me.birth_date ?? undefined, state: me.state_province ?? undefined, address: me.address_line ?? undefined, avatarUrl: me.avatar_url ?? undefined });
      if (serverAnswers && (useAccountAnswers || Object.keys(answers).length === 0)) replaceAnswers(serverAnswers);
      if (serverPreferences && !preferences.saved) preferences.save(serverPreferences.goals, serverPreferences.sensitivities);
      router.replace(routes.home);
    },
    [answers, preferences, replaceAnswers, saveSession, update, router],
  );
  return { local, finish };
}

/**
 * The app's useAccountGate: guests can look around, but features that keep a history need an account. `requireAccount`
 * returns true when the person may go ahead; for a guest it explains why and offers to create one or sign in.
 */
export function useAccountGate() {
  const router = useRouter();
  const { guest } = useUser();
  const createAccount = useCallback(() => router.push(routes.signUp), [router]);
  const signIn = useCallback(() => router.push(routes.signIn), [router]);
  const requireAccount = useCallback(
    (purpose: string) => {
      if (!guest) return true;
      showAlert('Create a free account', `${purpose} Your answers, scans and cart on this device come with you.`, [
        { text: 'Not now', style: 'cancel' },
        { text: 'Sign in', onPress: signIn },
        { text: 'Create account', onPress: createAccount },
      ]);
      return false;
    },
    [guest, signIn, createAccount],
  );
  return { guest, requireAccount, createAccount, signIn };
}

/**
 * The app's useSignOut: forgets the session and the person's answers, scans, preferences, cart and wishlist in this
 * browser, then goes to `destination`. `forgetEverything` also wipes every other saved value (deleting an account).
 */
/** True while a sign out is on its way to its own destination, so the signed-out page guard does not send it elsewhere. */
export const signingOut = { current: false };

export function useSignOut() {
  const router = useRouter();
  const { signOut: endSession, user } = useUser();
  const { reset: clearAnswers } = useAnswers();
  const { scans, clear: clearScans } = useScans();
  const { clear: clearPreferences } = usePreferences();
  const { clear: clearCart } = useCart();
  const { clear: clearWishlist } = useWishlist();
  const { clearAll: clearPhotos } = usePhotos();
  return useCallback(
    async (destination: 'signIn' | 'welcome', forgetEverything = false) => {
      if (forgetEverything && user) await removeAccountValues(user.email);
      signingOut.current = true;
      endSession();
      await logout();
      clearAnswers();
      clearScans(forgetEverything ? 'all' : (await parkScanPhotos(scans)) ? 'keep' : 'scans');
      clearPreferences();
      clearCart();
      clearWishlist();
      clearPhotos();
      clearShelfCache();
      if (forgetEverything) await AsyncStorage.removeMany(Object.values(STORAGE_KEYS)).catch(() => {});
      router.replace(destination === 'signIn' ? routes.signIn : routes.welcome);
      setTimeout(() => (signingOut.current = false), 1500);
    },
    [router, endSession, user, clearAnswers, scans, clearScans, clearPreferences, clearCart, clearWishlist, clearPhotos],
  );
}

/**
 * Demo mode only: a browser that was already signed in to the demo account before it had questionnaire answers kept
 * empty answers (they are read from the account at sign-in). Fills in only the answers this browser is missing.
 */
export function useDemoAnswersUpgrade() {
  const { user } = useUser();
  const { answers, replace } = useAnswers();
  const done = useRef(false);
  useEffect(() => {
    if (!USING_LOCAL_BACKEND || done.current || user?.email.toLowerCase() !== DEMO_EMAIL) return;
    done.current = true;
    (async () => {
      try {
        const account = answersFromForm((await getOnboardingForm()).answers, getLatestQuestionnaire());
        const merged = mergeAnswers(account, answers);
        if (Object.keys(merged).length > Object.keys(answers).length) replace(merged);
      } catch {
        // The demo profile just stays as it is.
      }
    })();
  }, [user, answers, replace]);
}

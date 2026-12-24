import { Dispatch, SetStateAction, useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { onOtherTab } from './storage';
import { useUser } from './UserContext';

/** Where one account's copy of a value is kept: "clara.appointments@ayesha@example.com". */
export const accountKey = (baseKey: string, email: string) => `${baseKey}@${email.toLowerCase()}`;

/**
 * Like useStoredState, but each account keeps its own copy, so whoever signs in next on the phone neither sees this
 * person's data nor loses their own (the same problem as QA #18, for appointments, notifications, routine ticks and
 * reminders). Signed out or a guest, the value lives under `baseKey`; signed in, under `accountKey(baseKey, email)`.
 *
 * What a guest made (and, once, what older versions kept under `baseKey`) is carried into the account they sign in
 * with when that account has nothing of its own yet, and then removed from `baseKey`.
 */
export function useAccountStoredState<T>(baseKey: string, initial: T): [T, Dispatch<SetStateAction<T>>, boolean] {
  const { user, ready: userReady } = useUser();
  const key = user ? accountKey(baseKey, user.email) : baseKey;
  // The value and the key it was read from: until the current key has been read, the initial value is shown.
  const [state, setState] = useState<{ key: string | null; value: T }>({ key: null, value: initial });
  const initialRef = useRef(initial);

  useEffect(() => {
    if (!userReady) {
      return undefined;
    }
    let cancelled = false;
    (async () => {
      let value = initialRef.current;
      try {
        const raw = await AsyncStorage.getItem(key);
        if (raw != null) {
          value = JSON.parse(raw) as T;
        } else if (key !== baseKey) {
          const carried = await AsyncStorage.getItem(baseKey);
          if (carried != null) {
            value = JSON.parse(carried) as T;
            await AsyncStorage.setItem(key, carried);
            await AsyncStorage.removeItem(baseKey);
          }
        }
      } catch (error) {
        console.warn(`[storage] could not read "${baseKey}"`, error);
      }
      if (!cancelled) {
        setState({ key, value });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, baseKey, userReady]);

  // Written back under the key it belongs to, only once that key has been read.
  useEffect(() => {
    if (state.key) {
      AsyncStorage.setItem(state.key, JSON.stringify(state.value)).catch(() => {});
    }
  }, [state]);

  // Web only: another tab of this browser changed this account's value.
  useEffect(() => onOtherTab(key, raw => raw != null && setState({ key, value: JSON.parse(raw) as T })), [key]);

  const ready = state.key === key;
  const setValue = useCallback<Dispatch<SetStateAction<T>>>(
    action =>
      setState(prev =>
        prev.key === null ? prev : { key: prev.key, value: typeof action === 'function' ? (action as (old: T) => T)(prev.value) : action },
      ),
    [],
  );
  return [ready ? state.value : initial, setValue, ready];
}

/** Deleting an account: removes every value kept for it on this phone. */
export async function removeAccountValues(email: string) {
  const suffix = `@${email.toLowerCase()}`;
  const keys = (await AsyncStorage.getAllKeys().catch(() => [] as string[])).filter(key => key.endsWith(suffix));
  if (keys.length) {
    await AsyncStorage.removeMany(keys).catch(() => {});
  }
}

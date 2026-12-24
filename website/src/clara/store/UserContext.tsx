import React, { createContext, ReactNode, useCallback, useContext, useMemo } from 'react';
import { profile } from '../data/profile';
import { STORAGE_KEYS, useStoredState } from './storage';
import { clearCheckoutDraft } from './checkoutDraft';

export type User = {
  name: string;
  email: string;
  /** "yyyy-mm-dd" */
  birthday?: string;
  state?: string;
  address?: string;
  /** The country the person lives in, by name (optional). Its code goes to the AI with each plan for the weather and season. */
  country?: string;
  /** The profile photo saved on the account (a signed link that expires; refreshed from the server on each start). */
  avatarUrl?: string;
};

/** Shown on Personal details until the user saves their own (the sample profile from the design). */
export const SAMPLE_DETAILS = { birthday: '', state: '', address: '' };

/** A guest visit: when it began, so a retention period can end it once one is decided. */
export type GuestVisit = { startedAt: string };

/** What a guest sees where a name would go. */
export const GUEST_NAME = 'Guest';

type UserValue = {
  /** The signed-in user, or null when signed out. */
  user: User | null;
  /** True while someone uses the app as a guest: no account, everything kept on this phone. Never true together with `user`. */
  guest: boolean;
  /** Starts a guest visit (from the profile preview's "Continue as guest"). */
  continueAsGuest: () => void;
  /** Name and email to show: the user's own, or the sample profile while none is signed in. */
  name: string;
  email: string;
  birthday: string;
  state: string;
  address: string;
  country: string;
  /** False until the saved session has been read from storage. */
  ready: boolean;
  signIn: (email: string, name?: string) => void;
  signOut: () => void;
  update: (patch: Partial<User>) => void;
};

const UserContext = createContext<UserValue | null>(null);

/** "amelia.jane@x.com" -> "Amelia Jane": the display name used when only an email is known (sign in has no name field). */
const nameFromEmail = (email: string) =>
  email
    .split('@')[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map(part => part[0].toUpperCase() + part.slice(1))
    .join(' ');

/** The signed-in user. Only name and email are kept, never a password, and the session is saved so a reload stays signed in. */
export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser, userReady] = useStoredState<User | null>(STORAGE_KEYS.user, null);
  const [guestVisit, setGuestVisit, guestReady] = useStoredState<GuestVisit | null>(STORAGE_KEYS.guest, null);
  const ready = userReady && guestReady;
  const guest = !user && !!guestVisit;

  const continueAsGuest = useCallback(() => setGuestVisit(current => current ?? { startedAt: new Date().toISOString() }), [setGuestVisit]);

  const signIn = useCallback(
    (email: string, name?: string) => {
      // Signing in or up ends a guest visit: what the guest did on this phone now belongs to the account.
      setGuestVisit(null);
      const cleanEmail = email.trim();
      setUser(current => {
        // Signing in again as the same person keeps what they saved (name, birthday, state, address).
        const same = current && current.email.toLowerCase() === cleanEmail.toLowerCase() ? current : null;
        return { ...same, email: cleanEmail, name: name?.trim() || same?.name || nameFromEmail(cleanEmail) };
      });
    },
    [setUser, setGuestVisit],
  );
  const signOut = useCallback(() => {
    clearCheckoutDraft();
    setUser(null);
    setGuestVisit(null);
  }, [setUser, setGuestVisit]);
  const update = useCallback((patch: Partial<User>) => setUser(current => (current ? { ...current, ...patch } : current)), [setUser]);

  const value = useMemo<UserValue>(
    () => ({
      user,
      guest,
      continueAsGuest,
      // A guest has no name or details of their own, and must never be shown the design's sample person.
      name: user?.name ?? (guest ? GUEST_NAME : profile.name),
      email: user?.email ?? (guest ? '' : profile.email),
      // The design's sample values only stand in while nobody is signed in; a real account shows what it has saved, or nothing.
      birthday: user ? user.birthday ?? '' : guest ? '' : SAMPLE_DETAILS.birthday,
      state: user ? user.state ?? '' : guest ? '' : SAMPLE_DETAILS.state,
      address: user ? user.address ?? '' : guest ? '' : SAMPLE_DETAILS.address,
      country: user?.country ?? '',
      ready,
      signIn,
      signOut,
      update,
    }),
    [user, guest, continueAsGuest, ready, signIn, signOut, update],
  );
  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser() {
  const ctx = useContext(UserContext);
  if (!ctx) {
    throw new Error('useUser must be used inside UserProvider');
  }
  return ctx;
}

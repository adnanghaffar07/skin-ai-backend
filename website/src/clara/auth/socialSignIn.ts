import { GOOGLE_WEB_CLIENT_ID, USING_LOCAL_BACKEND } from '../api/config';
import type { SocialProvider } from '../api/auth';
import { showAlert } from '../components/common/AppAlert';
import { DEMO_GOOGLE_EMAIL, DEMO_GOOGLE_NAME, DEMO_GOOGLE_TOKEN } from '@/web/localBackend';

/**
 * Web version of the app's social sign-in. Google: Google Identity Services gives an ID token in the browser for the same
 * web client ID the app uses, and that token goes to Supabase exactly as the app sends it. Apple: not offered on the web
 * yet (the app offers it on iPhone only). With the local demo backend there is no Google project, so a small account
 * chooser offers the demo Google account instead, and the local backend signs it in.
 */
export type SocialToken = { provider: SocialProvider; idToken: string; nonce?: string; name?: string };

export class SignInCancelled extends Error {}

export const googleReady = () => USING_LOCAL_BACKEND || GOOGLE_WEB_CLIENT_ID.length > 0;
export const appleOffered = () => false;
export const appleReady = () => false;

type Gis = {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback: (response: { credential?: string }) => void }): void;
      renderButton(place: HTMLElement, options: Record<string, string | number>): void;
      disableAutoSelect(): void;
    };
  };
};

let script: Promise<Gis> | null = null;
function loadGis(): Promise<Gis> {
  script ??= new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = 'https://accounts.google.com/gsi/client';
    el.async = true;
    el.onload = () => resolve((window as unknown as { google: Gis }).google);
    el.onerror = () => {
      script = null;
      reject(new Error('Google sign-in could not be loaded. Check your connection and try again.'));
    };
    document.head.appendChild(el);
  });
  return script;
}

function nameFromToken(idToken: string): string | undefined {
  try {
    const bytes = Uint8Array.from(atob(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder().decode(bytes)) as { name?: string };
    return payload.name;
  } catch {
    return undefined;
  }
}

/** The demo's stand-in for Google's own window. */
export function demoGoogleToken(): Promise<SocialToken> {
  return new Promise((resolve, reject) =>
    showAlert('Choose a Google account', `Local preview: continue as ${DEMO_GOOGLE_NAME} (${DEMO_GOOGLE_EMAIL}).`, [
      { text: 'Cancel', style: 'cancel', onPress: () => reject(new SignInCancelled()) },
      { text: 'Continue', onPress: () => resolve({ provider: 'google', idToken: DEMO_GOOGLE_TOKEN, name: DEMO_GOOGLE_NAME }) },
    ]),
  );
}

/**
 * Draws Google's own "Continue with Google" button in `place`. Google opens its account chooser from it in every
 * browser, unlike the automatic prompt, which browsers block or hide for weeks once it was closed.
 */
export async function drawGoogleButton(place: HTMLElement, onToken: (token: SocialToken) => void) {
  const google = await loadGis();
  google.accounts.id.initialize({
    client_id: GOOGLE_WEB_CLIENT_ID,
    callback: response => {
      if (response.credential) onToken({ provider: 'google', idToken: response.credential, name: nameFromToken(response.credential) });
    },
  });
  place.replaceChildren();
  google.accounts.id.renderButton(place, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', logo_alignment: 'center', width: Math.min(400, Math.max(200, Math.round(place.clientWidth))) });
}

export async function appleToken(): Promise<SocialToken> {
  throw new Error('Sign in with Apple is not available on the website yet.');
}

export async function signOutOfProviders() {
  const google = (window as unknown as { google?: Gis }).google;
  google?.accounts.id.disableAutoSelect();
}

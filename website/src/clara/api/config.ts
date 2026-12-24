/**
 * Where the Clara backend lives (web version of the app's config).
 *
 * NEXT_PUBLIC_WEB_APP=demo runs on a demo backend inside the browser (src/web/localBackend): nothing is sent to the live
 * Clara servers, and every account, order and diary entry stays in this browser. NEXT_PUBLIC_WEB_APP=1 uses the real
 * servers, and the build stops unless all three are set (web-app-switch.mjs):
 *   NEXT_PUBLIC_CLARA_API_URL=/api/v1   (the website's own address, as the API serves the website; or a full address)
 *   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
 *   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
 */
const REMOTE_API = (process.env.NEXT_PUBLIC_CLARA_API_URL ?? '').replace(/\/$/, '');
const REMOTE_SUPABASE = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');

/** True when no real backend is configured: requests are answered inside the browser. */
export const USING_LOCAL_BACKEND = !REMOTE_API || !REMOTE_SUPABASE;
/** Saved delivery addresses (Profile and checkout). */
export const SAVED_ADDRESSES_ENABLED = true;
/** Home, Office and own names for addresses: the real API does not keep them, so there an address goes by its city. */
export const ADDRESS_LABELS_ENABLED = USING_LOCAL_BACKEND;
/** Placeholder origin the local backend answers for; never a real server. */
export const LOCAL_ORIGIN = 'https://clara-local.invalid';

export const API_BASE_URL = USING_LOCAL_BACKEND ? `${LOCAL_ORIGIN}/api/v1` : REMOTE_API;
/** Links in emails need a full address. With NEXT_PUBLIC_CLARA_API_URL=/api/v1 that is the live site, also on a test link. */
export const EMAIL_LINKS_URL = API_BASE_URL.startsWith('/') ? `${(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.claraskin.ai').replace(/\/$/, '')}${API_BASE_URL}` : API_BASE_URL;
/** The website's own privacy policy and terms pages. */
export const PRIVACY_URL = '/privacy/';
export const TERMS_URL = '/terms/';
export const SUPABASE_URL = USING_LOCAL_BACKEND ? `${LOCAL_ORIGIN}/supabase` : REMOTE_SUPABASE;
export const SUPABASE_PUBLISHABLE_KEY = USING_LOCAL_BACKEND ? 'local' : process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/**
 * Prints every API call to the console ("[api] ...", passwords and tokens hidden) in development builds only.
 * Release builds (TestFlight, store, release APK) never log.
 */
export const API_LOGS = __DEV__;

/** Sent with app analytics so numbers can be split by release. Set by `npm run set-version` with the store version. */
export const APP_VERSION = '1.0.6';

/** Requests that take longer than this are given up on, so a bad connection shows an error instead of a spinner for ever. */
export const REQUEST_TIMEOUT_MS = 20000;

/**
 * The market the catalogue and prices come from. Only the US is stocked today; which markets and currencies launch is
 * still an open decision, and a signed-in person's profile market should replace this once it is collected.
 */
export const DEFAULT_MARKET = 'US';

/**
 * Google sign-in client IDs from Google Cloud Console (APIs & Services > Credentials). They are public identifiers, not
 * secrets. The Web client is the one set in Supabase (Authentication > Providers > Google); the iOS client's reversed ID
 * is also a URL scheme in ios/ClaraSkinAI/Info.plist. Empty means Google sign-in is not set up yet: the button says so.
 */
export const GOOGLE_WEB_CLIENT_ID = '937127851257-2n8v0ovcl3pl1o5m9rs5g396oq0afj34.apps.googleusercontent.com';
export const GOOGLE_IOS_CLIENT_ID = '937127851257-42sgfdokhv4gvojuh73vi9960019flsi.apps.googleusercontent.com';
/**
 * Sign in with Apple (iPhone). Turn on once the Apple provider is enabled in Supabase (Authentication > Providers >
 * Apple, client ID com.claraskinai) and Sign in with Apple is enabled for the app ID in Apple Developer.
 */
export const APPLE_SIGN_IN_ENABLED = true;

/**
 * The web app (sign-in, questions, scan, shop, profile) ships only when NEXT_PUBLIC_WEB_APP says so:
 *   unset   off: the site is the marketing pages only, as if the web app were not in the project
 *   1       on, against the real servers (all three addresses below must be set)
 *   demo    on, with made-up data that stays in the browser. Never allowed on the live site.
 */
const NEEDED = ['NEXT_PUBLIC_CLARA_API_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];

export function webAppMode(env = process.env) {
  const value = (env.NEXT_PUBLIC_WEB_APP ?? '').trim();
  if (value === '' || value === '0') return 'off';
  if (value === 'demo') {
    if (env.VERCEL_ENV === 'production') throw new Error('NEXT_PUBLIC_WEB_APP=demo is not allowed on the live site: it has made-up accounts and payments.');
    return 'demo';
  }
  if (value !== '1') throw new Error(`NEXT_PUBLIC_WEB_APP must be 1, demo or unset, not "${value}".`);
  const missing = NEEDED.filter(name => !env[name]?.trim());
  // Without these the web app would quietly run on made-up data.
  if (missing.length) throw new Error(`NEXT_PUBLIC_WEB_APP=1 also needs ${missing.join(', ')}.`);
  return 'on';
}

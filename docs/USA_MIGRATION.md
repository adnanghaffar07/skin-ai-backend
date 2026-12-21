# Moving Clara from Mumbai to the USA

**On move day follow [MOVE_DAY.md](MOVE_DAY.md)**: it is newer than sections 3 and later here.

Supabase cannot move a project to another region, so Clara moves to a new project in **East US (North Virginia,
us-east-1)**. Vercel moves with it, from `bom1` to `iad1`: a server far from its database is slow.

Mumbai (`iwfcfomrrsltczksyoaz`) keeps serving customers until step 3, and `scripts/move-region.mjs` only reads from it.

## 1. Before anything else: the app update

Apps released up to 1.0.4 have the Mumbai address built in. After the move they cannot sign in or renew a login.

1. Deploy this backend. `https://www.claraskin.ai/api/v1/app-config` must answer with the Mumbai address.
2. Release the app version that reads that address (`src/api/supabaseProject.ts` in skin-app) on both stores.
3. Move only when most active people have updated.

## 2. Set up the new project (customers notice nothing)

1. Done on 21 December 2026: `clara-skin-ai-us` (`ikmgihfmsvztsmryrwix`), CA organization, East US (North Virginia).
   Use a paid plan before step 3: the free plan has no daily backups and pauses inactive projects.
2. Create `.env.move` in this folder (git ignores it). The addresses come from **Connect > Session pooler** (port 5432),
   without the password; the secret keys from **Project Settings > API Keys**. Never commit or share this file.

   ```
   OLD_DATABASE_URL=postgresql://postgres.iwfcfomrrsltczksyoaz@aws-0-ap-south-1.pooler.supabase.com:5432/postgres
   NEW_DATABASE_URL=postgresql://postgres.ikmgihfmsvztsmryrwix@aws-2-us-east-1.pooler.supabase.com:5432/postgres
   OLD_DB_PASSWORD=''
   NEW_DB_PASSWORD=''
   OLD_SECRET_KEY=''
   NEW_SECRET_KEY=''
   ```
   **Never reset Mumbai's database password:** the live API logs in as `postgres` with it (seen in pg_stat_statements on 21
   December 2026), so Clara would go down. Copy it from `DATABASE_URL` in Vercel.
3. Make the tables, then check that both projects have the same structure:

   ```bash
   node --env-file=.env.move scripts/move-region.mjs schema
   ```
   ```bash
   node --env-file=.env.move scripts/move-region.mjs compare
   ```
4. Rehearse the copy. It is safe to repeat (`data` then needs `--replace`). Rehearsed on 21 December 2026: all tables
   identical, 86 files; `data` took 10 minutes and `files` 2 from Pakistan, and they can run at the same time.

   ```bash
   node --env-file=.env.move scripts/move-region.mjs data
   ```
   ```bash
   node --env-file=.env.move scripts/move-region.mjs files
   ```
5. In the new project's SQL editor, give the API's login a password: `alter role clara_api with password '...';`
6. Authentication: copy the Site URL, redirect URLs, rate limits, email confirmation and password settings, and the Email,
   Apple and Google providers. Create the Send Email Hook to `/api/v1/auth/email-hook`; its secret is new.
   Done on 21 December 2026. The hook secret goes into Vercel on move day only.
7. Apple and Google consoles: nothing to change. The app sends the phone's own sign-in token (`grant_type=id_token`), so the
   web callback is not used. For web sign-in later, add `https://ikmgihfmsvztsmryrwix.supabase.co/auth/v1/callback`.
8. Do **not** schedule the notification job yet: people would get every reminder twice.

## 3. Move day (about 30 minutes offline)

1. Keep a copy of the current Vercel values, for going back.
2. Vercel: set `MAINTENANCE=1` and redeploy. API calls now answer "Clara is being updated".
3. Mumbai, Authentication: turn off new sign-ups. The app talks to Supabase directly for these, so step 2 does not stop them.
4. Mumbai SQL editor: `select cron.unschedule('clara-notifications');`
5. Copy the latest data and files. Every table is compared by checksum, and a mismatch saves nothing:

   ```bash
   node --env-file=.env.move scripts/move-region.mjs data --replace
   ```
   ```bash
   node --env-file=.env.move scripts/move-region.mjs files
   ```
6. In the code: change `bom1` to `iad1` in `vercel.json`, and in `src/legal/legal-pages.ts` change the sentence that says
   Clara's database and servers are in India (its test checks for "India" too). Step 7's deploy publishes both.
7. Vercel, new values: `DATABASE_URL` (`postgresql://clara_api.ikmgihfmsvztsmryrwix:<password>@aws-2-us-east-1.pooler.supabase.com:6543/postgres`), `SUPABASE_URL` (`https://ikmgihfmsvztsmryrwix.supabase.co`),
   `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_9jfKbh_Bvn4nyQThvAuhPw_DiIqJVv8`), `SUPABASE_SECRET_KEY`, `SUPABASE_EMAIL_HOOK_SECRET`. Set all of them: the first two of the
   `SUPABASE_` values fall back to Mumbai when missing. Remove `MAINTENANCE` and deploy.
8. New project SQL editor: run `supabase/notifications-schedule.example.sql` with the cron secret filled in by hand.
9. Check: `/api/v1/app-config` names the new project; sign-in with email, Apple and Google; an old account's scans, photos
   and orders; a new scan; the payment screen (cancel it); a password-reset email; the job after 15 minutes.

## Going back

Until step 7 nothing has changed for customers: remove `MAINTENANCE`, turn sign-ups and the Mumbai job back on. After step 7
put the old values and `bom1` back, but anything customers did in the new project since then is lost. Once real orders
arrive there, fix problems in place instead.

## Afterwards

- In the app, change the built-in address and key in `src/api/config.ts` to the new project, for the next release.
- Change `DEFAULT_SUPABASE_URL` and `DEFAULT_SUPABASE_PUBLISHABLE_KEY` in `src/config/env.validation.ts`, and `.env.example`.
- Keep the Mumbai project for 30 days, then take a last backup before deleting it.
- Delete `.env.move`.

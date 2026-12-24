# Move day: working document for Claude

Moves Clara's live database from Mumbai to the USA. The user says when. Read this whole file before doing anything.
Background and the setup already done: [USA_MIGRATION.md](USA_MIGRATION.md). Where the two differ, this file wins.

| | Mumbai (live until step 9) | USA (new) |
|---|---|---|
| Supabase project | `skin-ai-dev` | `clara-skin-ai-us` |
| Ref | `iwfcfomrrsltczksyoaz` | `ikmgihfmsvztsmryrwix` |
| Region / Vercel region | ap-south-1 / `bom1` | us-east-1 / `iad1` |
| Pooler host | `aws-0-ap-south-1.pooler.supabase.com` | `aws-2-us-east-1.pooler.supabase.com` |
| Publishable key (public) | in `src/config/env.validation.ts` | `sb_publishable_9jfKbh_Bvn4nyQThvAuhPw_DiIqJVv8` |

Both are in the CA organization. The `cktmhfhwrnomrgoppbza` project in another organization was a mistake. Never use it.

## State on 21 December 2026

Done:
- Backend `2546731` is live: `/api/v1/app-config` (answers Mumbai) and the `MAINTENANCE` switch (off).
- USA project: tables identical to Mumbai, a rehearsal copy of all data and 86 files, and sign-in settings (email, Google,
  Apple, email hook). The rehearsal data is old by now; step 6 replaces it.
- App code that reads `/app-config` is written in skin-app and tested on the iPhone simulator.

Not done:
- App 1.0.5 (build 28) with that code: not committed, built, tested on Android, or released. Store version is 1.0.4 (27).
- A real sign-in on the USA project has never been tested.
- `clara_api` has no password in the USA project. CA is on the Free plan.

## Rules

- Never type, print or ask for passwords, keys or secrets in chat. The user pastes them in `.env.move`, Supabase or Vercel.
- Never reset Mumbai's database password: the live API logs in with it. Never pause or delete `skin-ai-dev`.
- Never run the copy with old and new swapped. The script refuses, so do not work around it.
- The user changes Vercel, deploys, commits and runs SQL on the live database, unless they ask Claude to.
- Ask before turning maintenance on (step 3) and before the switch (step 9). A "go" for one is not a "go" for the other.
- Test account Ayesha: no orders, deletions, sign-outs or preference changes without asking. Never complete a payment.

## A. Before a date is agreed

Apple approving 1.0.4 is **not** enough to move. The order is: 1.0.4 approved, then 1.0.5 released, then people update.

1. 1.0.5 is live on **both** stores. Only 1.0.5 (build 28) and later can follow the move.
2. Most active people have it. Android shows the version name and iPhone the build number, so run on **Mumbai**:

   ```sql
   select left(user_agent, 40) as app, count(distinct user_id) as people,
          max(coalesce(refreshed_at, created_at at time zone 'utc'))::date as last_seen
   from auth.sessions
   where coalesce(refreshed_at, created_at at time zone 'utc') > now() - interval '14 days'
   group by 1 order by 2 desc;
   ```
   Old: `ClaraSkinAI/1.0.4` or lower, and `ClaraSkinAI/27 CFNetwork` or lower. Tell the user how many people that is. They
   cannot sign in after the move until they update. The user decides if the number is acceptable.
3. CA is on Supabase Pro (daily backups). The user upgrades.
4. The USA project is awake: Free projects are paused when unused. If paused, the user restores it in the dashboard.
5. Pick a quiet hour, not around 03:00 UTC (the daily job).

## B. The day before (customers notice nothing)

1. `git log 2546731..HEAD -- supabase/migrations`: any new migration must also be run on the USA project.
2. `.env.move` still has all four private values (check filled or empty only, never print them). Then:

   ```bash
   node --env-file=.env.move scripts/move-region.mjs compare
   ```
   It must say the two projects have the same structure.
3. The user sets a password for the API's login, in the **USA** SQL editor, and keeps it in a password manager. Letters and
   digits only, so it needs no escaping in the address:
   `alter role clara_api with password '...';`
4. The user has at hand: that password, the USA secret key, the USA email hook secret (`v1,whsec_...`, saved on 21
   December) and `CRON_SECRET`.
5. The user saves a private copy of today's Vercel values: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SECRET_KEY`, `SUPABASE_EMAIL_HOOK_SECRET`. Note which ones are not set: that matters for going back.
6. Prepare the code change, **do not deploy it yet**:
   - `vercel.json`: `bom1` to `iad1`.
   - `src/legal/legal-pages.ts`, "Where your information is stored": India (Mumbai) becomes the United States. Update
     `legal-pages.spec.ts` and the policy's date. Show the user the new sentence first.
   - Run the tests, type check and lint.
   Nothing else may be deployed between steps 3 and 9.

## C. Move day (plan 45 minutes, about 30 offline)

| # | Who | Step |
|---|---|---|
| 1 | Claude | Check health, `/app-config` (Mumbai), alerts. Repeat A2 and `compare`. Write down the row counts of `auth.users` and `public.orders`. |
| 2 | Claude | Ask: "Ready to take Clara offline for about 30 minutes?" |
| 3 | User | Vercel: `MAINTENANCE=1`, redeploy the **current** version. Claude checks: `/me` answers 503 `MAINTENANCE`, health 200. |
| 4 | User | Mumbai > Authentication > Sign In / Providers: turn off "Allow new users to sign up". The app signs up with Supabase directly, so step 3 does not stop it. |
| 5 | User | Mumbai SQL editor: `select cron.unschedule('clara-notifications');` |
| 6 | Claude | Copy, both at the same time, in the background (data took 10 minutes, files 2): `data --replace` and `files`. |
| 7 | Claude | Check: every table "identical", all files present, `auth.users` and `public.orders` counts as on Mumbai now. **Any mismatch: stop, do not switch.** |
| 8 | Claude | Ask: "The copy is complete. Switch Clara to the USA?" |
| 9 | User | Vercel: set the five values below, **remove `MAINTENANCE`**, and deploy the prepared code change. |
| 10 | User | USA SQL editor: `supabase/notifications-schedule.example.sql` with `CRON_SECRET` filled in by hand. Never save the filled-in file. |
| 11 | Both | The checks in D. |

Commands for step 6:

```bash
node --env-file=.env.move scripts/move-region.mjs data --replace
```
```bash
node --env-file=.env.move scripts/move-region.mjs files
```

Values for step 9. Set **all five**: `SUPABASE_URL` and the publishable key silently fall back to Mumbai when missing, and
the secret key was read from Mumbai's Vault, which is empty in the USA project (without it, photos answer 503).

| Vercel variable | New value |
|---|---|
| `DATABASE_URL` | `postgresql://clara_api.ikmgihfmsvztsmryrwix:<password>@aws-2-us-east-1.pooler.supabase.com:6543/postgres` |
| `SUPABASE_URL` | `https://ikmgihfmsvztsmryrwix.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_9jfKbh_Bvn4nyQThvAuhPw_DiIqJVv8` |
| `SUPABASE_SECRET_KEY` | the USA secret key |
| `SUPABASE_EMAIL_HOOK_SECRET` | the USA hook secret |

`DATABASE_SSL_CA`: if it is set, check that its certificate also covers the USA project.

The live API has logged in as `postgres` until now, and `clara_api` has fewer rights. A "permission denied" error after the
switch is most likely this. To rule it out before move day, run the API locally as `clara_api` against the USA copy.

## D. Checks after the switch

1. `/api/v1/health` is ok and `/api/v1/app-config` names `ikmgihfmsvztsmryrwix`.
2. The app (1.0.5), already signed in: it renews its login by itself; scans, photos, routine and My Orders load.
3. Sign-in with email, Google and Apple, on iPhone and Android. The user types passwords.
4. A password-reset email arrives, from Clara's address, and its link works.
5. A new scan finishes and its photo opens. The payment screen opens (close it, do not pay).
6. The website opens, and pages are not slower than before.
7. After 15 minutes the notification job has run: USA `select status, start_time from cron.job_run_details order by start_time desc limit 3;`
8. No new rows in `public.ops_alerts`, and Vercel and Supabase logs are clean. Look again after an hour and the next day.
9. Stripe > Webhooks: events that got a 503 during maintenance were sent again and answered 200.

A few people may have to sign in once more: a login renewed on Mumbai during the copy is newer than the copied one.

The Supabase connector named "Skin Ai Dev Connector" only reaches Mumbai. For the USA project use the dashboard or `.env.move`.

## E. Going back

- **Before step 9:** remove `MAINTENANCE` and redeploy, turn sign-ups on again, and schedule the Mumbai job again (same SQL
  file, Mumbai editor). Nothing is lost.
- **After step 9, before real customer activity:** put the saved Vercel values back (delete the ones that were not set),
  deploy the previous version, unschedule the USA job, then do the two Mumbai steps above.
- **After customers have ordered or signed up in the USA project:** do not go back, their data would be lost. Fix it there.

## F. Afterwards

1. Keep Mumbai untouched for 30 days, with sign-ups off. Then take a last backup and ask the user before anything is deleted.
2. Next app release: the built-in address and key in skin-app `src/api/config.ts`.
3. Backend: `DEFAULT_SUPABASE_URL` and `DEFAULT_SUPABASE_PUBLISHABLE_KEY` in `src/config/env.validation.ts`, `.env.example`,
   and the Mumbai mentions in `docs/AI_SERVICE_CONTRACT.md` (tell the AI developer the region changed).
4. The user deletes `.env.move`.
5. Fill in below what happened, and update Claude's memory note.

## Log

| Date | What happened |
|---|---|
| 21 Dec 2026 | Rehearsal copy and sign-in settings done. Backend `2546731` live. Waiting for Apple's review of 1.0.4. |

## Web app on the website (only if it is live by then)

If `NEXT_PUBLIC_WEB_APP=1` is set in Vercel, the website holds its own copy of the database project's address and key,
read when the site is built. On move day change `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
to the USA project's values together with the backend's, then redeploy. Without this, web sign-in keeps using Mumbai.
Change them for Preview too, if the test link (`docs/WEB_TEST_LINK.md`) is still set up. `NEXT_PUBLIC_CLARA_API_URL` is `/api/v1`
and stays. Check photo uploads from the browser.

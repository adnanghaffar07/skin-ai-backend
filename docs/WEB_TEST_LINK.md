# Private test link for the web app

A Vercel preview of the website with the web app switched on. The live site stays as it is.

**It uses the live database, live Stripe and real email.** Test accounts, orders and payments made there are real.

## 1. Vercel: settings (before the first build)

Vercel > the backend project > Settings.

**Environment Variables**: add these four, for **Preview** only (not Production):

| Name | Value |
|---|---|
| `NEXT_PUBLIC_WEB_APP` | `1` |
| `NEXT_PUBLIC_CLARA_API_URL` | `/api/v1` |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://iwfcfomrrsltczksyoaz.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_mc89QElgn31NiMWUX08kMw_4u1tdih2` (public by design) |

They are read when the site is built, so a change needs a new build.

**The same page**: each of these that exists for Production must also be ticked for **Preview**, with the same value:

- `DATABASE_URL`, `DATABASE_SSL_CA`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`
- `PAYMENTS_MODE`, `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`
- `AI_SERVICE_MODE`, `AI_SERVICE_URL`, `AI_SERVICE_KEY`, `AI_TIMEOUT_MS`, `PRICE_MARKUP_PERCENT`
- `EMAIL_MODE`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`

Leave these for Production only: `GA4_MEASUREMENT_ID`, `GA4_API_SECRET`, `CRON_SECRET`, `MAINTENANCE`. Some of the names
above may not exist at all; that is fine.

**Git** (or Environments > Production): the production branch must not be `web-app-test`.

**Deployment Protection**: keep **Vercel Authentication** on for previews. Then only people in the Vercel team can open the link.

## 2. Build the link

Commit the work, then push it to its own branch only. Pushing `feature/mvp-foundation` may publish the live site.

    git push origin HEAD:web-app-test

Vercel > Deployments shows the build. Copy the address with `-git-web-app-test-` in it: it stays the same for later builds.

## 3. Google sign-in

Google Cloud Console > APIs & Services > Credentials > the **Web** client starting with `937127851257-2n8v0ovcl3pl1`.
Under **Authorized JavaScript origins** add both, with no slash at the end:

- the address from step 2
- `https://www.claraskin.ai` (for the launch)

Google can take from five minutes to a few hours to apply it. Nothing else in that client changes.

## 4. Nothing to change

- **Supabase**: sign-in and photo storage already accept requests from websites. Links in emails open the live site.
- **Stripe**: the live webhook keeps going to the live server. It uses the same database, so it also confirms orders
  placed on the test link.

## 5. Test

1. `<address>/api/v1/health`: `payments` must not be `off`, and `ai` and `email` must match the live site's own health page.
2. `<address>/start/`: answer the questions on a phone, create an account and scan with the camera. The results must show
   "View full AI analysis", findings marked "From your photo", and products marked "For you" (the live AI service).
3. Sign out, then sign in with Google.
4. Change the profile photo, and make sure it is still there after signing out and in.
5. Place one small order with a real card and save the card. It must turn to Confirmed. Refund it in Stripe.
6. Sign in to the phone app with the same account: scan, cart and order must be there.
7. Mark the test account as a tester on the Activity page.

## 6. Going live

1. Approve the privacy policy wording that covers the website.
2. Decide about Apple sign-in: people who joined with Apple on iPhone have no such button on the website.
3. Add the four settings from step 1 for **Production** and deploy.

To go back: remove `NEXT_PUBLIC_WEB_APP` from Production and redeploy. The site is then the public pages only.

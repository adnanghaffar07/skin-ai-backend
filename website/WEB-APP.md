# Clara web app (preview build)

The Clara mobile app's screens and flow, rebuilt for the browser inside this website. The marketing pages are unchanged.

## Run it

    npm install
    NEXT_PUBLIC_WEB_APP=demo npm run dev        # then open http://localhost:3000/start/

`npm run build` makes a static export in `out/` (it can go on Vercel as it is).

## Turning it on

The web app is **off** unless `NEXT_PUBLIC_WEB_APP` is set (`web-app-switch.mjs`). Its pages are named `page.web.tsx`, so
with it off they are not built at all and the website is the same as before.

| `NEXT_PUBLIC_WEB_APP` | What is built |
| --- | --- |
| not set, or `0` | The website alone |
| `demo` | The web app with made-up data in the browser. Refused on the live site. |
| `1` | The web app with the real server. The build stops if a value below is missing. |

For `1`, also set:

    NEXT_PUBLIC_CLARA_API_URL=/api/v1
    NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>

These are read when the site is built, so a change needs a new deploy. The server sends the web app's own security rules
(camera, Stripe, Google, photo storage) from `src/website/website.middleware.ts`. The scan engine is stored compressed
(`scripts/web-app-files.mjs`) to stay under Vercel's reply limit.

Demo mode: `NEXT_PUBLIC_WEB_APP=demo npm run dev`, then http://localhost:3000/start/. No real server is called.

## Where things are

- `src/clara/` - the app's own logic copied from `feature/mvp-foundation` (stores, API client, recommendations, routine, face analysis). Kept close to the app so changes can be ported both ways.
- `src/shims/` - web stand-ins for React Native modules (storage, images, Platform).
- `src/web/` - web-only code: routes, shell, UI kit, the local demo backend, payment dialog.
- `app/(app)/` - the pages. `src/web/styles/app.css` - the app's design tokens and components.

## Status

Every screen of the app flow is built: welcome, questionnaire, sign up / sign in, home, face scan (camera or photo upload),
scan results, progress, skin report with PDF download, AI skin detail, skin diary, notifications, shop, product page,
reviews, compare, routine, wishlist, cart, checkout and payment, orders and tracking, profile, my shelf, personal
details, skin preferences, privacy (download my data, delete account), payment methods and consultation notes.

### Home dashboard

`app/(app)/home/page.tsx` is the app's HomeScreen with the same hooks and the same order: greeting, weekly check-in
(after `SCAN_FOLLOW_UP_DAYS`), skin snapshot or "Get your first skin check", skin focus, today's ritual (evening from
17:00), weekly progress, skin diary (account only), shelf (signed in only), two picks (plan products first, then
`recommend()`, no out-of-stock, no duplicates) and the skin note, or the save-profile card for a guest.

- Layout: one column on a phone; a 12-column grid from 760px (pairs at 6/6); from 1200px snapshot 7 | focus 5,
  ritual 7 | progress 5, diary 5 | shelf 7, picks 8 | note 4. A guest's picks sit beside the diary and save-profile card.
  Blocks are `<Block span tablet rows fill>` in the page; the CSS is under "Home dashboard" in `src/web/styles/app.css`.
- Web-only additions: the diary card shows "Loading your diary…" and, when `GET /diary/summary` fails, "Your diary
  could not be loaded" with "Try again" (the app shows the empty card). The bell shows a dot when there are unread
  notifications, and the sidebar shows the unread count next to Notifications.
- Tested states and screenshots (1440, 1280, 834, 390): `../screens-next/dashboard/`.

### Profile

`app/(app)/profile/page.tsx` is the app's ProfileScreen. It has the same data and rules: skin type from the
questionnaire; concerns from the scan, then the answers; last scan; the menu filtered by checkout and the dermatologist
flag; account-only rows ask a guest to sign up.

- Desktop (from 1024px):
  - A side column holds the identity card. It has the photo, with the app's + badge to change it, the name, the email,
    the account type and "Edit details".
  - Below it is the skin overview: skin type, concerns, last scan, sensitivity and skin goals, with "View skin report"
    or "Take your first scan", and "Set your skin goals" when none are set.
  - The menu rows are in groups: Account, My skincare, and Settings and privacy. Sign out sits apart under a divider.
  - A phone and a tablet stack the same blocks in the app's order.
  - The CSS is in `src/web/styles/screens/profile.css`.
- Ported from the app:
  - The notification bell.
  - Change photo on the avatar (`useProfilePhotoPicker` in `src/web/ui/ProfilePhoto.tsx`, shared with Personal details).
- Web additions asked for in the profile brief:
  - Sensitivity and skin goals in the overview.
  - The report link.
  - A "Sign out?" confirmation (the app signs out at once).
- "Skin type: Not set" means the account has no questionnaire answers. It is never filled in for the person.
- Tested states and screenshots (1440, 1280, 834, 390): `../screens-next/profile/`.

### Demo-only stand-ins (local preview)

These replace flows that need the real backend. They switch off with demo mode.

- Card payment:
  - The payment sheet takes only Stripe's published test cards (`src/web/ui/payment/testCards.ts`, with a self-check).
  - Decline cards such as 4000 0000 0000 0002 are refused, with Stripe's message.
  - "Save this card" keeps only the brand, last 4 digits and expiry, which list under Payment methods.
- Continue with Google: an account chooser signs in google.demo@claraskin.ai.
- Forgot password: the "Check your email" message offers "Open the link", which sets a new password in the browser.
- Store badges on the website: before a store link is set, a click shows "The ... link will be added here when the app
  launches."

## Developer handoff

The front end is complete. What is left is backend set-up, all of it on the developer side.

### 1. Turn it on

See "Turning it on" above.

### 2. Endpoints each screen uses (all under `NEXT_PUBLIC_CLARA_API_URL`, defined in `src/clara/api/`)

| Screen | Endpoints |
| --- | --- |
| Questionnaire, sign up | GET /questionnaires/onboarding/active, POST /onboarding/form, POST /consents, Supabase Auth |
| Home, profile | GET /me, GET /recommendations/latest, GET /routines/current |
| Face scan, results | POST /scans/analysis-upload-url, POST /scan-results, GET /scan-results, POST /scans, POST /scans/{id}/upload-url, POST /recommendations |
| Progress, skin report, AI skin detail | GET /scan-results, GET /recommendations/latest (the PDF is made in the browser) |
| Skin diary | GET /diary, GET /diary/summary, PUT /diary/{date}, DELETE /diary/{date} |
| Notifications, skin preferences | GET/PUT /me/notification-settings, GET/PUT /me/preferences |
| Shop, product, compare | GET /products, GET /products/{id} |
| Reviews | GET/PUT/DELETE /products/{id}/reviews, POST /reviews/{id}/report, POST /reviews/{id}/hide-author, PUT/DELETE /reviews/{id}/helpful |
| Routine | GET /routines/current, POST /routines/current/steps/{id}/complete |
| Cart, checkout, orders | GET /payments/config, POST /orders/stock-check, POST /orders, GET /orders, GET /orders/{id}, POST /orders/{id}/cancel |
| Payment methods | GET /payments/methods, DELETE /payments/methods/{id} |
| Saved addresses, checkout | GET/POST /me/addresses, PUT/DELETE /me/addresses/{id}, POST /me/addresses/{id}/default (new, see Gaps) |
| My shelf | GET/POST /me/shelf, DELETE /me/shelf/{id} |
| Personal details | GET/PATCH /me, POST /me/avatar/upload-url, PUT/DELETE /me/avatar |
| Privacy | GET /consents, POST /consents, GET /me/export, DELETE /me |
| Consultation notes | GET/POST /me/consultations, PUT/DELETE /me/consultations/{id}, POST /me/consultations/photo-upload-url |

### 3. Gaps that need the developer

- Done: Stripe's Payment Element, paying with a saved card, saving a card, and the real `/me/addresses` (which has no
  Home/Office label, so the label is hidden with the real server).
- Uploads: avatar, consultation photos and scan photos ask the API for an upload URL and PUT the file there. The Mumbai
  project's storage accepts this from any website (checked 25 December 2026); check the USA project on move day.
- `CORS_ORIGINS` is not needed while the website calls its own address (`NEXT_PUBLIC_CLARA_API_URL=/api/v1`).
- Push notifications: the browser has no app push token, so `/me/push-devices` is not called. Reminders
  (`src/clara/native/alarm.ts`) ring only while Clara is open in a tab. They show on the page, plus a browser
  notification once the person allows it from Skin preferences. Reminders with every tab closed would need web push
  (a service worker and VAPID keys).
- Dermatologist booking is switched off, as in the app.
- Google sign-in uses the app web client id already in `src/clara/api/config.ts`; the website origin must be added to
  that client in Google Cloud (Authorized JavaScript origins). Steps: `docs/WEB_TEST_LINK.md`.

## Demo login

- The demo account comes with one completed face scan (`src/web/localBackend/demoScan.ts`): the web app's own analysis of
  `/images/scan-review.webp`, dated two days before the account is first seeded in a browser. It comes down through the
  account sync (`src/web/sync.ts`, the app's useAccountSync), so it never
  replaces a scan made in that browser. Demo mode only.
- It also has a finished questionnaire (`DEMO_FORM_ANSWERS`, test answers in line with that photo), so its profile shows
  a skin type, sensitivity and goals.


In local demo mode every browser has a ready account: demo@claraskin.ai / clara-demo (seeded in src/web/localBackend/index.ts). It is not created when a real backend is connected.

## Demo wellness tips (to be replaced with the app's exact text)

The demo backend (`src/web/localBackend/index.ts`, `demoSuggestions`) returns the app's four Skin wellness tips. The even-tone text is the app's own. The other three start with the app's words and end with a short clause of ours, to be replaced with the app's exact text:
- Winter weather adjustments: "The dry air in winter can draw moisture away from the skin. Using" + our ending.
- Water intake: "Sipping water throughout the day can help support the way the skin f(eels)" + our ending.
- Consistent rest: "Aiming for a regular sleep schedule can help support the overall look of" + our ending.

## Staying in step with the app

- `src/web/sync.ts` (mounted once in `ClaraProviders`) is the app's account sync: after sign-in, on each page load and
  when the tab is looked at again, it sends what the server has not heard yet and brings down answers, scans, choices and
  routine ticks. It also keeps the cart and wishlist with the account (`/me/saved`), so they are the same on every device.
- Several tabs: storage changes in one tab show in the others (`onOtherTab`), sign-out included. Only one tab renews the
  sign-in at a time (`navigator.locks`), because a Supabase refresh token works once.
- My Orders and order tracking ask for news when opened, when looked at again and every 30 seconds.
- The diary loads a month at a time: the server gives at most 92 days per request.
- `app/(app)/error.web.tsx` is the app's "Something went wrong" page.
- Only in the demo: a photo for a product of one's own on the shelf, and choosing a default card. The server has neither.
- Not offered: Sign in with Apple (it needs Apple's web set-up; the app offers it on iPhone only) and alarms that ring
  while the site is closed.
- AI: as in the app, the browser never calls the AI service or holds its key. `POST /recommendations` (answers, scan levels
  and, with consent, the uploaded photo's key) and `POST /orders/stock-check` make the API call it. When a plan holds
  products the browser has not loaded, `usePlanProducts` (`src/web/sync.ts`) loads the catalogue again.

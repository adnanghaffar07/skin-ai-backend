# Google Analytics

Clara's own Activity page (`/api/v1/admin`, Activity tab) is the complete record. Google Analytics gets a smaller copy,
sent by the server. It is off until both keys below are in Vercel.

## Set it up

Done on 24 December 2026, in the company's "Code automation AI" Analytics account:

- Property **Clara Skin AI** (Pakistan time, US dollar), separate from the company website's property.
- Web data stream **Clara app** (`https://app.claraskin.ai`, only a label: no website is needed there), Measurement ID
  `G-Q9EM37WDBN`. Enhanced measurement is off. Ignore Google's "tag" instructions and its "no data" warning.
- Google signals is off. Leave it off.

Still to do:

1. Admin > Data streams > Clara app > **Measurement Protocol API secrets**: accept the terms > **Create**, name it
   "Clara server", and copy the secret value.
2. Vercel > the backend project > Settings > Environment Variables, Production only: `GA4_MEASUREMENT_ID` (above) and
   `GA4_API_SECRET`. Never put the secret in chat, email or the code. Do this only once the new privacy policy is live,
   then redeploy.
3. To give someone access to Clara only: Admin > **Property access management** (not Account access management, which
   also opens the company website's numbers) > add their Google email as **Viewer**.

Check it: use app 1.0.6 or newer on a phone that is not a tester's, then open Reports > Realtime. The normal reports take
a day or two to fill.

To switch it off, delete the two variables and redeploy.

## What Google gets

App opened and left, sign-ups, shop searches (never the words), the names of shop and account screens, product viewed,
wishlist, cart, checkout, payment failed, and paid orders with their number and amount. With each: a scrambled phone id,
country, state and city, phone model, system, language and app version.

**Never:** names, emails, Clara's own ids, IP addresses, which product it was, or anything from the questionnaire, scans,
routine or diary. `google-analytics.ts` lists what may be sent; anything not on the list is not sent.

## Who is left out

- App versions before 1.0.6: they do not have the "Share app usage" switch (Profile > Privacy & permissions), and
  Google requires that people can say no.
- Anyone who turned the switch off.
- The team and everyone marked as a tester.
- The EU, EEA, UK and Switzerland, where people must be asked first, and phones whose country is not known.

So Google's numbers are always lower than the Activity page's. Google also does not promise complete reports for data
sent only by a server. When the two differ, trust the Activity page.

# Clara Skin AI website

Single-page marketing site for the Clara Skin AI app, with separate Privacy and Terms pages.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000 with hot reload
npm run build      # static export into ./out
npm start          # serves ./out on http://localhost:3000
```

Set the production domain at build time so canonical URLs, Open Graph URLs, the sitemap and robots.txt use it:

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build
```

`./out` is plain static files and can go on any static host (Vercel, Netlify, S3, Cloudflare Pages). Turn on gzip or Brotli on the host; it is the biggest performance win left.

## Stack and why

| Piece | Why |
| --- | --- |
| Next.js 16 (App Router, static export) | Component structure, metadata API, sitemap and robots generation, font self-hosting. No server needed. |
| GSAP + ScrollTrigger + SplitText | Pinned and scrubbed scroll scenes, the travelling phone timeline, text reveals. One motion engine for everything. |
| Lenis | Smooth inertial scrolling on top of native scroll, so keyboard, anchors and screen readers keep working. Off for touch devices and reduced motion. |
| CSS 3D | The phone mockup. Live DOM screens inside a real 3D object, no WebGL or model files. |

Not used on purpose: Three.js / React Three Fiber (the phone is CSS 3D), Framer Motion (GSAP already covers it).

## Structure

```
app/                     pages, layout (fonts, metadata), sitemap.ts, robots.ts, icons
src/config/site.ts       domain, store links, contact, social (empty until confirmed)
src/styles/tokens.css    Clara design tokens (colours, type, radii, motion)
src/styles/*.css         base, layout (nav/footer/phone slots), phone, screens, sections
src/components/phone/    Phone (3D device), screens (app UI), TravellingPhone, SlotPhone
src/components/sections/ Hero, Problem, Intro, HowItWorks, Personalised, Shop, Privacy, Download
src/components/layout/   Nav, Footer, Logo, StoreBadges, Icons
src/motion/              GSAP setup, Lenis, phone screen store
src/fonts/               WOFF2 subsets of the fonts bundled in the app
public/images, /brand    images and logo extracted from the APK
```

## The travelling phone

On desktop (1024 px and wider, motion allowed) one fixed phone moves between "slots" in the page
(`<SlotPhone>`). Each slot sets where the phone sits, its rotation and its screen.
`TravellingPhone.tsx` measures the slots and builds one scroll-scrubbed timeline.
On smaller screens and with reduced motion, each slot shows its own inline phone instead.

## App screens: important

No screenshots of the running app were available, and the APK could not be run here. The screens in
`src/components/phone/screens.tsx` are rebuilt in HTML from the APK's own fonts, colours, photography
and exact interface text. The layouts are an interpretation, not a capture.

To use real screenshots: save them as `public/screens/<id>.png` (ids: welcome, question, scan, analysing,
insights, routine, home, product, cart, checkout, ready) and list them in `SCREEN_IMAGES` in `screens.tsx`.
No other code changes are needed.

## Things to fill in before launch

- `NEXT_PUBLIC_SITE_URL` (production domain).
- `site.stores` in `src/config/site.ts`: Google Play / App Store links. Until set, badges show "Coming soon".
- `site.contactEmail` and `site.social`: none were found in the app or the documents.
- The full Privacy Policy and Terms live in the app (served from the API). The site pages summarise them and point to the app.

/*
 * Clara app screens shown inside the phone mockups.
 *
 * IMPORTANT: no screenshots of the running app were available when this site
 * was built (the APK could not be run, and it contains no screenshots).
 * These screens are rebuilt in HTML from what the APK does contain:
 * its fonts, colours, photography and the exact interface text.
 * Layouts are an interpretation, not a capture.
 *
 * To use a real screenshot, save it as public/screens/<id>.png (1080 x 2240 or
 * similar 9:19.5 ratio) and set `image` for that id in SCREEN_IMAGES below.
 */
import type { ReactNode } from "react";

export type ScreenId =
  | "welcome"
  | "question"
  | "scan"
  | "analysing"
  | "insights"
  | "routine"
  | "home"
  | "product"
  | "cart"
  | "checkout"
  | "ready";

/** Drop real screenshots here, e.g. question: "/screens/question.png" */
export const SCREEN_IMAGES: Partial<Record<ScreenId, string>> = {
  welcome: "/screens/welcome.webp",
  question: "/screens/question.webp",
  scan: "/screens/scan.webp",
  analysing: "/screens/analysing.webp",
  insights: "/screens/insights.webp",
  routine: "/screens/routine.webp",
  home: "/screens/home.webp",
  product: "/screens/product.webp",
  cart: "/screens/cart.webp",
  checkout: "/screens/checkout.webp",
  ready: "/screens/ready.webp",
};

export const SCREEN_LABELS: Record<ScreenId, string> = {
  welcome: "Clara app welcome screen",
  question: "Skin questionnaire in the Clara app asking about skin type",
  scan: "Guided face scan in the Clara app with a circle to centre your face",
  analysing: "Clara app analysing a face photo",
  insights: "Clara skin results describing redness, shine and dark spots in plain words",
  routine: "Morning and evening skincare routine in the Clara app",
  home: "Clara app home screen showing today’s skin focus and routine",
  product: "Product page in Clara showing why the product was picked for you",
  cart: "Cart and secure checkout in the Clara app",
  checkout: "Secure checkout in the Clara app with delivery options",
  ready: "Skincare profile ready screen in the Clara app",
};

const I = {
  chevron: (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
      <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  back: (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
      <path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
      <path d="M5 12.5l4.2 4L19 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  bag: (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
      <path d="M6 8h12l-1 12H7L6 8zm3 0V6a3 3 0 016 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  ),
  heart: (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
      <path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  ),
  sun: (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
      <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
};

function StatusBar({ dark = false }: { dark?: boolean }) {
  return (
    <div className={`sx-status${dark ? " sx-status--dark" : ""}`} aria-hidden="true">
      <span>9:41</span>
      <span className="sx-status__icons">
        <i className="sx-sig" />
        <i className="sx-wifi" />
        <i className="sx-batt" />
      </span>
    </div>
  );
}

function TabBar({ active }: { active: "Home" | "Scan" | "Progress" | "Routine" | "Cart" | "Profile" }) {
  const tabs = ["Home", "Scan", "Progress", "Routine", "Cart", "Profile"] as const;
  return (
    <div className="sx-tabs" aria-hidden="true">
      {tabs.map((t) => (
        <span key={t} className={t === active ? "is-on" : undefined}>
          <i />
          {t}
        </span>
      ))}
    </div>
  );
}

function Welcome() {
  return (
    <div className="sx sx-welcome">
      <img loading="lazy" decoding="async" className="sx-welcome__bg" src="/images/scan-intro.webp" alt="" />
      <StatusBar />
      <div className="sx-welcome__panel">
        <img loading="lazy" decoding="async" className="sx-welcome__logo" src="/brand/logo-ink.webp" width={667} height={330} alt="" />
        <p className="sx-serif sx-welcome__title">
          Your skin,
          <br />
          cared for daily
        </p>
        <span className="sx-btn">Let’s listen to your skin</span>
        <span className="sx-link">Continue as guest</span>
      </div>
    </div>
  );
}

function Question() {
  const options = ["Oily", "Dry", "Combination", "Normal / Balanced", "Not sure"];
  return (
    <div className="sx sx-pad">
      <StatusBar />
      <div className="sx-top">
        <span className="sx-icon">{I.back}</span>
        <span className="sx-progress">
          <i style={{ width: "20%" }} />
        </span>
        <span className="sx-muted sx-xs">Skip</span>
      </div>
      <p className="sx-kicker">Skin type</p>
      <p className="sx-serif sx-h">How would you describe your skin?</p>
      <ul className="sx-options">
        {options.map((o, i) => (
          <li key={o} className={i === 2 ? "is-on" : undefined}>
            {o}
            <span className="sx-radio">{i === 2 ? I.check : null}</span>
          </li>
        ))}
      </ul>
      <span className="sx-btn sx-btn--bottom">Continue</span>
    </div>
  );
}

function Scan() {
  return (
    <div className="sx sx-scan">
      <img loading="lazy" decoding="async" className="sx-scan__bg" src="/images/scan-guide.webp" alt="" />
      <StatusBar dark />
      <div className="sx-scan__ring">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="48" className="sx-scan__track" />
          <circle cx="50" cy="50" r="48" className="sx-scan__arc" />
        </svg>
      </div>
      <div className="sx-scan__copy">
        <p className="sx-serif">Centre your face in the circle</p>
        <p className="sx-xs">Keep moving your head slowly in a circle</p>
      </div>
    </div>
  );
}

function Analysing() {
  return (
    <div className="sx sx-analysing">
      <StatusBar />
      <div className="sx-analysing__photo">
        <img loading="lazy" decoding="async" src="/images/scan-analysing.webp" alt="" />
        <i className="sx-analysing__line" />
      </div>
      <img loading="lazy" decoding="async" className="sx-analysing__orb" src="/images/analysing-orb.webp" width={462} height={456} alt="" />
      <p className="sx-serif sx-h sx-center">All done. Reading your skin…</p>
      <p className="sx-muted sx-xs sx-center">Cosmetic observations, not a diagnosis.</p>
    </div>
  );
}

function Insights() {
  const rows = [
    { t: "Uneven tone", s: "From your photo" },
    { t: "Uneven texture", s: "From your answers" },
    { t: "Under-eye darkness", s: "From your photo" },
  ];
  return (
    <div className="sx sx-pad">
      <StatusBar />
      <p className="sx-kicker">Your skin at a glance</p>
      <p className="sx-serif sx-h">What Clara noticed</p>
      <div className="sx-photo-row">
        <img loading="lazy" decoding="async" src="/images/scan-review.webp" alt="" />
        <p className="sx-xs sx-muted">A closer look at visible features from your scan.</p>
      </div>
      <ul className="sx-list">
        {rows.map((r) => (
          <li key={r.t}>
            <span>
              <b>{r.t}</b>
              <em className="sx-chip">{r.s}</em>
            </span>
            <span className="sx-icon sx-muted">{I.chevron}</span>
          </li>
        ))}
      </ul>
      <p className="sx-disclaimer">Results are cosmetic observations, not a medical diagnosis.</p>
    </div>
  );
}

function Routine() {
  const steps = [
    { n: "Cleanser", d: "Morning and evening · 1 min", done: true },
    { n: "Moisturiser", d: "Morning and night, on slightly damp skin.", done: true },
    { n: "Sunscreen", d: "Every morning · reapply outdoors", done: false },
  ];
  return (
    <div className="sx sx-pad">
      <StatusBar />
      <p className="sx-kicker">Your everyday ritual</p>
      <p className="sx-serif sx-h">Morning routine</p>
      <p className="sx-xs sx-muted sx-gap">Keep it simple and gentle: cleanser, moisturiser and SPF. Skip strong actives.</p>
      <ol className="sx-steps">
        {steps.map((s, i) => (
          <li key={s.n} className={s.done ? "is-done" : undefined}>
            <span className="sx-steps__n">{s.done ? I.check : i + 1}</span>
            <span>
              <b>{s.n}</b>
              <small>{s.d}</small>
            </span>
          </li>
        ))}
      </ol>
      <div className="sx-tip">
        <span className="sx-icon">{I.sun}</span>
        <span>Daily SPF helps protect your skin barrier.</span>
      </div>
      <TabBar active="Routine" />
    </div>
  );
}

function Home() {
  return (
    <div className="sx sx-pad">
      <StatusBar />
      <p className="sx-muted sx-xs">Good morning</p>
      <p className="sx-serif sx-h">Your skin, cared for daily</p>
      <div className="sx-focus">
        <img loading="lazy" decoding="async" src="/images/portrait-calm.webp" alt="" />
        <span>
          <small>Today’s skin focus</small>
          <b>Stay with gentle, fragrance-free care.</b>
        </span>
      </div>
      <div className="sx-card-row">
        <span className="sx-mini">
          <small>Today’s ritual</small>
          <b>Morning routine</b>
          <i className="sx-bar">
            <i style={{ width: "66%" }} />
          </i>
        </span>
        <span className="sx-mini">
          <small>Today’s progress</small>
          <b>2 of 3 steps</b>
          <i className="sx-bar">
            <i style={{ width: "66%" }} />
          </i>
        </span>
      </div>
      <p className="sx-kicker sx-mt">Personalized recommendations</p>
      <div className="sx-thumbs">
        <img loading="lazy" decoding="async" src="/images/product-cleanser-round.webp" alt="" />
        <img loading="lazy" decoding="async" src="/images/product-cream-round.webp" alt="" />
        <img loading="lazy" decoding="async" src="/images/product-serum-round.webp" alt="" />
      </div>
      <TabBar active="Home" />
    </div>
  );
}

function Product() {
  return (
    <div className="sx sx-product">
      <StatusBar />
      <div className="sx-product__hero">
        <img loading="lazy" decoding="async" src="/images/products-stone.webp" alt="" />
        <span className="sx-round sx-round--l">{I.back}</span>
        <span className="sx-round sx-round--r">{I.heart}</span>
      </div>
      <div className="sx-sheet">
        <p className="sx-kicker">Suitable for · Combination</p>
        <p className="sx-serif sx-h sx-h--s">Why it’s picked for you</p>
        <p className="sx-xs sx-muted">The closest matches for what your scan found and what you told us.</p>
        <ul className="sx-acc">
          <li>
            Ingredient check <span className="sx-icon">{I.chevron}</span>
          </li>
          <li>
            Key benefits <span className="sx-icon">{I.chevron}</span>
          </li>
          <li>
            How to use <span className="sx-icon">{I.chevron}</span>
          </li>
        </ul>
        <span className="sx-btn">
          <span className="sx-icon">{I.bag}</span> Add to cart
        </span>
      </div>
    </div>
  );
}

function Cart() {
  return (
    <div className="sx sx-pad">
      <StatusBar />
      <div className="sx-top">
        <span className="sx-icon">{I.back}</span>
        <span className="sx-serif sx-title">Cart</span>
        <span />
      </div>
      <ul className="sx-cart">
        <li>
          <img loading="lazy" decoding="async" src="/images/product-cleanser-round.webp" alt="" />
          <span>
            <b>Cleanser</b>
            <small>Morning routine · step 1</small>
          </span>
          <span className="sx-qty">1</span>
        </li>
        <li>
          <img loading="lazy" decoding="async" src="/images/product-cream-round.webp" alt="" />
          <span>
            <b>Moisturiser</b>
            <small>Morning routine · step 2</small>
          </span>
          <span className="sx-qty">1</span>
        </li>
      </ul>
      <div className="sx-sum">
        <span>Subtotal</span>
        <span className="sx-line" />
        <span>Estimated Delivery Fee</span>
        <span className="sx-line" />
      </div>
      <span className="sx-btn sx-btn--bottom">Proceed to checkout</span>
    </div>
  );
}

function Checkout() {
  const opts = ["Standard Delivery", "Express Delivery", "Next Day Delivery"];
  return (
    <div className="sx sx-pad">
      <StatusBar />
      <div className="sx-top">
        <span className="sx-icon">{I.back}</span>
        <span className="sx-serif sx-title">Checkout</span>
        <span />
      </div>
      <p className="sx-kicker">Delivery options</p>
      <ul className="sx-options sx-options--tight">
        {opts.map((o, i) => (
          <li key={o} className={i === 0 ? "is-on" : undefined}>
            <span>
              {o}
              {i < 2 ? <small>{["3–7 business days", "2–3 business days"][i]}</small> : null}
            </span>
            <span className="sx-radio">{i === 0 ? I.check : null}</span>
          </li>
        ))}
      </ul>
      <div className="sx-sum">
        <span>Total</span>
        <span className="sx-line" />
      </div>
      <span className="sx-btn sx-btn--bottom">Continue to Review and Place Order</span>
    </div>
  );
}

function Ready() {
  return (
    <div className="sx sx-ready">
      <StatusBar />
      <img loading="lazy" decoding="async" className="sx-ready__orb" src="/images/analysing-orb.webp" width={462} height={456} alt="" />
      <p className="sx-serif sx-ready__title">
        Your skincare profile
        <br />
        is ready.
      </p>
      <p className="sx-xs sx-muted sx-center">Your routine and product picks are built from the answers you keep.</p>
      <span className="sx-btn">Create free account</span>
      <span className="sx-link">Continue as guest</span>
    </div>
  );
}

export const SCREENS: Record<ScreenId, () => ReactNode> = {
  welcome: Welcome,
  question: Question,
  scan: Scan,
  analysing: Analysing,
  insights: Insights,
  routine: Routine,
  home: Home,
  product: Product,
  cart: Cart,
  checkout: Checkout,
  ready: Ready,
};

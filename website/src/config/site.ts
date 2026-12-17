/**
 * Central site configuration.
 *
 * Everything here is either verified from the Clara app (APK v1.0.3, build 21)
 * and its project documents, or deliberately left empty until the business
 * confirms it. Empty values hide the related UI instead of inventing data.
 */
export const site = {
  name: "Clara Skin AI",
  shortName: "Clara",
  /**
   * Production domain. Not confirmed yet, so set NEXT_PUBLIC_SITE_URL at build
   * time (for example https://www.example.com). Canonical URLs, the sitemap and
   * Open Graph URLs all read from this.
   */
  url: (process.env.NEXT_PUBLIC_SITE_URL || "https://www.claraskin.ai").replace(/\/$/, ""),
  title: "Clara: AI skin analysis app and personalised routine",
  description:
    "Take a short AI face scan and Clara describes your skin in plain words, picks products for your skin and budget, and builds your morning and evening routine.",
  ogTitle: "Clara: your skin, clearly understood",
  ogDescription:
    "A free skincare app. Scan your face, see what your skin is showing, and get product picks and a simple routine that suit you.",
  keywords: [
    "AI skin analysis app",
    "face scan skin analysis",
    "personalised skincare routine",
    "skincare products for redness",
    "skincare for dark spots",
    "skincare for even tone",
    "skincare for oily skin",
    "skincare for dry skin",
    "skincare on a budget",
  ],
  company: "CodeAutomation.ai LLC",
  locale: "en_US",
  /** Store links. Leave one null to show "coming soon" for that store. */
  stores: {
    googlePlay: "https://play.google.com/store/apps/details?id=com.claraskinai" as string | null,
    /** Set to https://apps.apple.com/app/id6827121924 once Apple approves the app (it 404s until then). */
    appStore: null as string | null,
  },
  /** Public support address (Google Play, App Store and the account-deletion page show it too). */
  contactEmail: "hello@claraskin.ai" as string | null,
  social: [] as { label: string; href: string }[],
};

export const nav = [
  { label: "How it works", href: "/#how-it-works" },
  { label: "What it reads", href: "/#what-it-reads" },
  { label: "Routine", href: "/#routine" },
  { label: "Personal picks", href: "/#personalised" },
  { label: "Shop", href: "/#shop" },
  { label: "Privacy", href: "/#privacy" },
  { label: "Questions", href: "/#faq" },
];

export function absoluteUrl(path = "/") {
  return site.url ? `${site.url}${path}` : undefined;
}

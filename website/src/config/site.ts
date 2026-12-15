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
  url: (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, ""),
  title: "Clara Skin AI: the AI skincare app that gets to know your skin",
  description:
    "Clara is an AI skincare app. Answer ten questions, take a guided face scan, and get skin observations, a morning and evening routine and product picks that explain why they suit you, then shop them in the app.",
  locale: "en_US",
  /** Store links. Leave one null to show "coming soon" for that store. */
  stores: {
    googlePlay: "https://play.google.com/store/apps/details?id=com.claraskinai" as string | null,
    appStore: "https://apps.apple.com/app/id6827121924" as string | null,
  },
  /** Public support address (Google Play, App Store and the account-deletion page show it too). */
  contactEmail: "hello@claraskin.ai" as string | null,
  social: [] as { label: string; href: string }[],
};

export const nav = [
  { label: "How it works", href: "/#how-it-works" },
  { label: "Personal picks", href: "/#personalised" },
  { label: "Shop", href: "/#shop" },
  { label: "Privacy", href: "/#privacy" },
];

export function absoluteUrl(path = "/") {
  return site.url ? `${site.url}${path}` : undefined;
}

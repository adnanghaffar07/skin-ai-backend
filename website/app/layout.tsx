import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { site, absoluteUrl } from "@/config/site";
import "@/styles/tokens.css";
import "@/styles/base.css";
import "@/styles/phone.css";
import "@/styles/screens.css";
import "@/styles/layout.css";
import "@/styles/sections.css";

/* Fonts bundled inside the Clara app, self-hosted here as WOFF2 subsets. */
const bodoni = localFont({
  src: "../src/fonts/BodoniModa-Regular.woff2",
  weight: "400",
  variable: "--ff-bodoni",
  display: "swap",
  preload: true,
});
const didot = localFont({
  src: "../src/fonts/GFSDidot-Regular.woff2",
  weight: "400",
  variable: "--ff-didot",
  display: "swap",
  preload: false,
});
const inter = localFont({
  src: [
    { path: "../src/fonts/Inter-Light.woff2", weight: "300" },
    { path: "../src/fonts/Inter-Regular.woff2", weight: "400" },
    { path: "../src/fonts/Inter-Medium.woff2", weight: "500" },
    { path: "../src/fonts/Inter-SemiBold.woff2", weight: "600" },
  ],
  variable: "--ff-inter",
  display: "swap",
});

export const metadata: Metadata = {
  ...(site.url ? { metadataBase: new URL(site.url) } : {}),
  title: { default: site.title, template: `%s | ${site.name}` },
  description: site.description,
  applicationName: site.name,
  keywords: [
    "AI skincare app",
    "skin analysis app",
    "personalized skincare recommendations",
    "skincare product recommendations",
    "skincare routine app",
    "face scan skincare",
  ],
  alternates: site.url ? { canonical: "/" } : undefined,
  openGraph: {
    type: "website",
    siteName: site.name,
    title: site.title,
    description: site.description,
    locale: site.locale,
    url: absoluteUrl("/"),
    images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "Clara Skin AI app with a portrait and a skin scan" }],
  },
  twitter: {
    card: "summary_large_image",
    title: site.title,
    description: site.description,
    images: ["/og-image.jpg"],
  },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#FEF8F5",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${bodoni.variable} ${didot.variable} ${inter.variable}`}>
      <body>{children}</body>
    </html>
  );
}

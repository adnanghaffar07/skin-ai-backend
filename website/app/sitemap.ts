import type { MetadataRoute } from "next";
import { site } from "@/config/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = site.url || "http://localhost:3000";
  return ["/", "/privacy/", "/terms/", "/delete-account/"].map((p, i) => ({
    url: `${base}${p}`,
    changeFrequency: "monthly",
    priority: i === 0 ? 1 : 0.4,
  }));
}

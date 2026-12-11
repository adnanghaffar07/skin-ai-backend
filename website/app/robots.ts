import type { MetadataRoute } from "next";
import { site } from "@/config/site";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/" }],
    // A sitemap reference must be absolute, so it is only added once the domain is set.
    ...(site.url ? { sitemap: `${site.url}/sitemap.xml` } : {}),
  };
}

import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  // Demo / non-production deployments are never indexed.
  if (env.demoMode || env.stage !== "production") return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/kitchen", "/service", "/reception", "/pos", "/login", "/api", "/es/mesa", "/en/mesa", "/mesa"] }],
    sitemap: `${env.siteUrl}/sitemap.xml`,
  };
}

import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { routing } from "@/i18n/routing";

const PATHS = ["", "/playroom", "/menu", "/reservations", "/birthdays", "/events", "/about", "/contact", "/privacy", "/terms"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.flatMap((p) => routing.locales.map((l) => ({
    url: `${env.siteUrl}/${l}${p}`,
    changeFrequency: p === "/menu" || p === "/events" ? ("daily" as const) : ("weekly" as const),
    priority: p === "" ? 1 : 0.7,
    alternates: { languages: Object.fromEntries(routing.locales.map((x) => [x, `${env.siteUrl}/${x}${p}`])) },
  })));
}

import { env } from "@/lib/env";

/** Canonical + hreflang alternates for a localized path ("/playroom"). */
export function alternates(locale: string, path: string) {
  const p = path === "/" ? "" : path;
  return {
    canonical: `${env.siteUrl}/${locale}${p}`,
    languages: { es: `${env.siteUrl}/es${p}`, en: `${env.siteUrl}/en${p}`, "x-default": `${env.siteUrl}/es${p}` },
  };
}

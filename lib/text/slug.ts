/** "Café con leche" -> "cafe-con-leche" (ASCII, lowercase, hyphenated, max 60). */
export function slugify(s: string, max = 60): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/g, "");
}

/** Builds a {es, en?} jsonb value, dropping an empty English text. */
export function i18n(es: string, en?: string | null): { es: string; en?: string } {
  const e = es.trim(); const n = (en ?? "").trim();
  return n ? { es: e, en: n } : { es: e };
}

export type I18nText = { es?: string; en?: string } | null | undefined;

/** Picks the localized text with controlled fallback to Spanish. */
export function tx(value: I18nText, locale: string): string {
  if (!value) return "";
  const v = value as Record<string, string | undefined>;
  return (v[locale] ?? v.es ?? v.en ?? "").toString();
}

/** True when the English translation is missing (admin warning). */
export function missingEn(value: I18nText): boolean {
  return !!value?.es && !value?.en?.trim();
}

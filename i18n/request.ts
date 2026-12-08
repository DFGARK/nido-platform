import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  return {
    locale,
    timeZone: "America/Guatemala",
    messages: (await import(`../messages/${locale}.json`)).default,
    // Controlled fallback: a missing key renders the Spanish text instead of breaking the page.
    getMessageFallback: ({ key, namespace }) => `${namespace ? namespace + "." : ""}${key}`,
  };
});

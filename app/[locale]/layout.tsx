import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { dmSans, fraunces } from "@/lib/fonts";
import { getBusiness } from "@/features/site/queries";
import { env } from "@/lib/env";
import "../globals.css";

export const viewport: Viewport = { themeColor: "#faf6ef", width: "device-width", initialScale: 1, viewportFit: "cover" };

// Public pages read live data (menu, hours, availability, CMS content published from the admin),
// so they render per request instead of at build time.
export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  const business = await getBusiness().catch(() => null);
  const noindex = env.demoMode || business?.is_demo || env.stage !== "production";
  return {
    metadataBase: new URL(env.siteUrl),
    title: { default: t("homeTitle"), template: `%s · ${t("siteName")}` },
    description: t("defaultDescription"),
    applicationName: t("siteName"),
    manifest: "/manifest.webmanifest",
    icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
    openGraph: { siteName: t("siteName"), locale: locale === "es" ? "es_GT" : "en_US", type: "website" },
    robots: noindex ? { index: false, follow: false } : { index: true, follow: true },
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("common");

  return (
    <html lang={locale} className={`${fraunces.variable} ${dmSans.variable}`} suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-white">
          {t("skipToContent")}
        </a>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}

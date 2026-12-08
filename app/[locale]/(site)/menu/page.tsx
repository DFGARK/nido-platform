import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MenuBrowser } from "@/components/menu/MenuBrowser";
import { getCatalog } from "@/features/catalog/queries";
import { getPublicSettings } from "@/features/site/queries";
import { tx } from "@/lib/i18n/text";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/menu">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("menuTitle"), description: t("menuDescription"), alternates: alternates(locale, "/menu") };
}

export default async function MenuPage({ params }: PageProps<"/[locale]/menu">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("menu");
  const td = await getTranslations("demo");
  const [catalog, settings] = await Promise.all([getCatalog(), getPublicSettings()]);
  const notice = tx(settings.menu_notice.allergy_notice, locale);
  return (
    <div className="mx-auto max-w-3xl px-5 pb-10 pt-8">
      <header className="animate-rise">
        <h1 className="font-display text-5xl">{t("title")}</h1>
        <p className="mt-3 text-lg text-muted">{t("subtitle")}</p>
        <p className="mt-2 text-sm text-muted">{t("viewOnly")}</p>
      </header>
      <div className="mt-6">
        {catalog.length ? <MenuBrowser categories={catalog} canOrder={false} allergyNotice={notice} demoLabel={td("badge")} />
          : <p className="py-16 text-center text-muted">{t("empty")}</p>}
      </div>
      {notice && <p className="mt-12 rounded-2xl bg-surface-muted p-5 text-sm text-muted">{notice}</p>}
    </div>
  );
}

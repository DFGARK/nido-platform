import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/terms">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("termsTitle"), alternates: alternates(locale, "/terms") };
}

/** Draft legal text: must be reviewed and approved by the business before launch (see docs/pending-decisions.md). */
export default async function TermsPage({ params }: PageProps<"/[locale]/terms">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("legal");
  const tm = await getTranslations("meta");
  return (
    <section className="paper">
      <article className="mx-auto max-w-2xl px-5 pb-20 pt-10">
        <h1 className="font-display text-4xl">{tm("termsTitle")}</h1>
        <p className="mt-4 rounded-xl border border-dashed border-warning/60 bg-[#fbf1dc] px-4 py-3 text-sm text-warning">{t("draftNotice")}</p>
        <p className="mt-8 whitespace-pre-line text-lg leading-relaxed">{t("termsBody")}</p>
      </article>
    </section>
  );
}

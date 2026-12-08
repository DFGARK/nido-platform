import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ContactBlock } from "@/components/public/ContactBlock";
import { ContactForm } from "@/components/public/ContactForm";
import { getBusinessHours, getFlags, getPublicSettings } from "@/features/site/queries";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/contact">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("contactTitle"), alternates: alternates(locale, "/contact") };
}

export default async function ContactPage({ params }: PageProps<"/[locale]/contact">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("contact");
  const [settings, hours, flags] = await Promise.all([getPublicSettings(), getBusinessHours(), getFlags()]);
  return (
    <section className="paper">
      <div className="mx-auto max-w-6xl px-5 pb-20 pt-10 lg:px-8">
        <h1 className="font-display text-5xl">{t("title")}</h1>
        <p className="mt-3 text-lg text-muted">{t("intro")}</p>
        <div className="mt-10"><ContactBlock settings={settings} hours={hours} /></div>
        {flags.contact_form && (
          <div className="mx-auto mt-16 max-w-2xl rounded-[28px] border border-line bg-surface p-6 shadow-soft sm:p-10">
            <h2 className="font-display text-3xl">{t("formTitle")}</h2>
            <div className="mt-6"><ContactForm /></div>
          </div>
        )}
      </div>
    </section>
  );
}

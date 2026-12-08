import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { PhotoFrame } from "@/components/branding/PhotoFrame";
import { Sprig } from "@/components/branding/Ornaments";
import { buttonClass } from "@/components/ui/Button";
import { getSection } from "@/features/site/queries";
import { tx, type I18nText } from "@/lib/i18n/text";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/about">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("aboutTitle"), alternates: alternates(locale, "/about") };
}

export default async function AboutPage({ params }: PageProps<"/[locale]/about">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const loc = locale as "es" | "en";
  const t = await getTranslations("about");
  const td = await getTranslations("demo");
  const tn = await getTranslations("nav");
  const section = (await getSection("about", "story")) ?? (await getSection("home", "about"));
  const title = tx(section?.title as I18nText | undefined, loc) || t("title");
  const body = tx(section?.body as I18nText | undefined, loc);
  const values = t("values").split("|");

  return (
    <>
      <section className="paper relative overflow-hidden">
        <Sprig className="absolute right-6 top-10 h-48 w-48 text-sage/40" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-5 pb-20 pt-10 md:grid-cols-12 md:items-center lg:px-8">
          <div className="md:col-span-6">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-forest">{t("kicker")}</p>
            <h1 className="font-display mt-4 text-5xl leading-[1.05]">{title}</h1>
            {body && <p className="mt-6 max-w-lg whitespace-pre-line text-lg text-muted">{body}</p>}
          </div>
          <div className="md:col-span-6">
            <PhotoFrame scene="cafe" shape="arch" alt={title} label={td("photoPending")} className="mx-auto aspect-[4/5] w-full max-w-md" />
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-5 py-20 lg:px-8">
        <h2 className="font-display text-3xl">{t("valuesTitle")}</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {values.map((v, i) => (
            <li key={v} className="reveal rounded-[24px] border border-line bg-surface p-6" style={{ transitionDelay: `${i * 80}ms` }}>
              <span className="font-display text-4xl text-honey" aria-hidden="true">0{i + 1}</span>
              <p className="font-display mt-3 text-2xl">{v}</p>
            </li>
          ))}
        </ul>
        <div className="mt-12 flex flex-wrap gap-3">
          <Link href="/playroom" className={buttonClass("primary")}>{tn("playroom")}</Link>
          <Link href="/menu" className={buttonClass("secondary")}>{tn("menu")}</Link>
        </div>
      </section>
    </>
  );
}

import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PhotoFrame } from "@/components/branding/PhotoFrame";
import { Blob, Squiggle } from "@/components/branding/Ornaments";
import { DemoTag } from "@/components/ui/Badge";
import { FaqList } from "@/components/public/FaqList";
import { PickPackageButton } from "@/components/events/PickPackageButton";
import { QuoteWizard } from "@/components/events/QuoteWizard";
import { getExtras, getPackages } from "@/features/events/queries";
import { getFaqs, getFlags, getPublicSettings } from "@/features/site/queries";
import { formatQ } from "@/lib/currency";
import { tx } from "@/lib/i18n/text";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/birthdays">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("birthdaysTitle"), description: t("birthdaysDescription"), alternates: alternates(locale, "/birthdays") };
}

export default async function BirthdaysPage({ params }: PageProps<"/[locale]/birthdays">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const loc = locale as "es" | "en";
  const t = await getTranslations("birthdays");
  const tc = await getTranslations("common");
  const td = await getTranslations("demo");
  const [packages, extras, settings, flags, faqs] = await Promise.all([getPackages(), getExtras(), getPublicSettings(), getFlags(), getFaqs()]);
  const eventFaqs = faqs.filter((f) => f.category === "events" || f.category === "birthdays");
  const hours = (m: number) => (m % 60 === 0 ? tc("hours", { count: m / 60 }) : tc("minutes", { count: m }));

  return (
    <>
      <section className="paper relative overflow-hidden">
        <Blob className="absolute -left-24 bottom-0 h-96 w-96 text-rose/25" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-5 pb-16 pt-10 md:grid-cols-12 md:items-center lg:px-8">
          <div className="animate-rise md:col-span-6">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-forest">{t("kicker")}</p>
            <h1 className="font-display mt-4 text-5xl leading-[1.02] sm:text-6xl">{t("title")}</h1>
            <p className="mt-6 max-w-md text-lg text-muted">{t("intro")}</p>
            <a href="#quote" className="mt-8 inline-flex rounded-full bg-forest px-6 py-3.5 font-medium text-warm-white shadow-soft hover:bg-primary-hover">{t("requestQuote")}</a>
          </div>
          <div className="md:col-span-6">
            <PhotoFrame scene="celebrate" shape="blob" alt={t("title")} label={td("photoPending")} priority className="mx-auto aspect-square w-full max-w-md" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 lg:px-8" aria-labelledby="pk">
        <h2 id="pk" className="font-display text-3xl sm:text-4xl">{t("packagesTitle")}</h2>
        <Squiggle className="mt-3 h-3 w-24 text-honey" />
        {packages.length === 0 ? (
          <p className="mt-8 rounded-2xl bg-surface-muted p-6 text-muted">{t("packagesEmpty")}</p>
        ) : (
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {packages.map((p, i) => (
              <article key={p.id} className={`reveal flex flex-col rounded-[28px] border p-6 shadow-soft ${i === 1 ? "border-honey bg-honey/10" : "border-line bg-surface"}`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-2xl">{tx(p.name, loc)}</h3>
                  {p.is_demo && <DemoTag label={td("badge")} />}
                </div>
                <p className="mt-2 text-muted">{tx(p.description, loc)}</p>
                <p className="font-display mt-5 text-3xl">{p.base_price_cents != null ? formatQ(p.base_price_cents) : <span className="text-xl">{t("priceOnRequest")}</span>}</p>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-muted">{t("duration")}</dt><dd className="font-medium">{hours(p.duration_minutes)}</dd></div>
                  <div><dt className="text-muted">{t("guestsIncluded")}</dt><dd className="font-medium">
                    {[p.children_included != null && t("childrenIncluded", { count: p.children_included }), p.adults_included != null && t("adultsIncluded", { count: p.adults_included })].filter(Boolean).join(" · ") || "—"}
                  </dd></div>
                </dl>
                {p.includes.length > 0 && (
                  <>
                    <p className="mt-5 text-sm font-medium">{t("includes")}</p>
                    <ul className="mt-2 space-y-1.5 text-sm">
                      {p.includes.map((x, j) => <li key={j} className="flex gap-2"><span className="text-forest" aria-hidden="true">✓</span>{tx(x, loc)}</li>)}
                    </ul>
                  </>
                )}
                {tx(p.restrictions, loc) && <p className="mt-4 text-xs text-muted">{tx(p.restrictions, loc)}</p>}
                <div className="mt-auto pt-6"><PickPackageButton id={p.id} variant={i === 1 ? "primary" : "secondary"}>{t("requestQuote")}</PickPackageButton></div>
              </article>
            ))}
          </div>
        )}

        {packages.length > 1 && (
          <div className="mt-16">
            <h3 className="font-display text-2xl">{t("compareTitle")}</h3>
            <div className="mt-4 overflow-x-auto rounded-2xl border border-line" role="region" tabIndex={0} aria-label={t("compareTitle")}>
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-surface-muted"><tr><th scope="col" className="p-3"><span className="sr-only">{t("package")}</span></th>
                  {packages.map((p) => <th key={p.id} scope="col" className="p-3 font-display text-base">{tx(p.name, loc)}</th>)}</tr></thead>
                <tbody className="divide-y divide-line">
                  <tr><th scope="row" className="p-3 font-medium">{t("basePrice")}</th>{packages.map((p) => <td key={p.id} className="p-3">{p.base_price_cents != null ? formatQ(p.base_price_cents) : t("priceOnRequest")}</td>)}</tr>
                  <tr><th scope="row" className="p-3 font-medium">{t("duration")}</th>{packages.map((p) => <td key={p.id} className="p-3">{hours(p.duration_minutes)}</td>)}</tr>
                  <tr><th scope="row" className="p-3 font-medium">{t("children")}</th>{packages.map((p) => <td key={p.id} className="p-3">{p.children_included ?? "—"}</td>)}</tr>
                  <tr><th scope="row" className="p-3 font-medium">{t("adults")}</th>{packages.map((p) => <td key={p.id} className="p-3">{p.adults_included ?? "—"}</td>)}</tr>
                  <tr><th scope="row" className="p-3 font-medium">{t("deposit")}</th>{packages.map((p) => <td key={p.id} className="p-3">{p.deposit_bps != null ? `${p.deposit_bps / 100}%` : "—"}</td>)}</tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {extras.length > 0 && (
          <div className="mt-16">
            <h3 className="font-display text-2xl">{t("extrasTitle")}</h3>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {extras.map((x) => (
                <li key={x.id} className="rounded-2xl border border-line bg-surface p-4">
                  <p className="flex items-center gap-2 font-medium">{tx(x.name, loc)} {x.is_demo && <DemoTag label={td("badge")} />}</p>
                  {tx(x.description, loc) && <p className="mt-1 text-sm text-muted">{tx(x.description, loc)}</p>}
                  <p className="mt-2 text-sm">{x.price_cents != null ? formatQ(x.price_cents) : t("priceOnRequest")}{x.pricing === "per_child" ? ` ${t("perChild")}` : x.pricing === "per_guest" ? ` ${t("perGuest")}` : ""}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section id="quote" className="scroll-mt-24 bg-cream/60 py-20">
        <div className="mx-auto max-w-3xl px-5">
          <h2 className="font-display text-3xl sm:text-4xl">{t("quoteTitle")}</h2>
          <p className="mt-2 text-muted">{t("quoteSubtitle")}</p>
          <div className="mt-8 rounded-[28px] border border-line bg-surface p-5 shadow-soft sm:p-8">
            <QuoteWizard
              packages={packages.map((p) => ({ id: p.id, name: p.name, base_price_cents: p.base_price_cents, is_demo: p.is_demo }))}
              extras={extras.map((x) => ({ id: x.id, name: x.name, price_cents: x.price_cents, pricing: x.pricing, is_demo: x.is_demo }))}
              whatsapp={settings.contact.whatsapp ?? null}
              enabled={flags.events !== false}
            />
          </div>
        </div>
      </section>

      {eventFaqs.length > 0 && (
        <section className="mx-auto max-w-3xl px-5 py-20"><FaqList faqs={eventFaqs} locale={locale} /></section>
      )}
    </>
  );
}

import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buttonClass } from "@/components/ui/Button";
import { DemoTag } from "@/components/ui/Badge";
import { PhotoFrame } from "@/components/branding/PhotoFrame";
import { Blob, Sprig } from "@/components/branding/Ornaments";
import { LiveStatusBadge } from "@/components/public/LiveStatusBadge";
import { getBusinessHours, getPlayroomLiveStatus, getPublicSettings } from "@/features/site/queries";
import { getBookingTypes, getPlayroomResource, getRates } from "@/features/reservations/queries";
import { groupHours } from "@/components/layout/SiteFooter";
import { formatQ } from "@/lib/currency";
import { tx } from "@/lib/i18n/text";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/playroom">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("playroomTitle"), description: t("playroomDescription"), alternates: alternates(locale, "/playroom") };
}

export default async function PlayroomPage({ params }: PageProps<"/[locale]/playroom">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const loc = locale as "es" | "en";
  const t = await getTranslations("playroom");
  const td = await getTranslations("demo");
  const tc = await getTranslations("common");
  const tf = await getTranslations("footer");
  const [settings, hours, live, resource, types, rates] = await Promise.all([
    getPublicSettings(), getBusinessHours(), getPlayroomLiveStatus(), getPlayroomResource(), getBookingTypes(), getRates(),
  ]);
  const visit = types.find((x) => x.key === "playroom_visit");
  const info = settings.playroom_info;
  const whatItems = t("whatItems").split("|");

  return (
    <>
      <section className="paper relative overflow-hidden">
        <Blob className="absolute -right-24 top-10 h-96 w-96 text-sage/25" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-5 pb-16 pt-10 md:grid-cols-12 md:items-center lg:px-8">
          <div className="md:col-span-6 animate-rise">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-forest">{t("kicker")}</p>
            <h1 className="font-display mt-4 text-5xl leading-[1.02] sm:text-6xl">{t("title")}</h1>
            <p className="mt-6 max-w-md text-lg text-muted">{t("intro")}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/reservations" className={buttonClass("primary", "lg")}>{t("bookCta")}</Link>
            </div>
            <div className="mt-6"><LiveStatusBadge status={live} /></div>
          </div>
          <div className="md:col-span-6">
            <PhotoFrame scene="playroom" shape="arch" alt={t("title")} label={td("photoPending")} priority className="mx-auto aspect-[4/5] w-full max-w-md shadow-lift" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 lg:px-8">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <h2 className="font-display text-3xl sm:text-4xl">{t("whatTitle")}</h2>
            <ul className="mt-8 space-y-4">
              {whatItems.map((w, i) => (
                <li key={w} className="reveal flex items-center gap-4 text-lg" style={{ transitionDelay: `${i * 60}ms` }}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sage/30 font-display text-forest">{i + 1}</span>
                  {w}
                </li>
              ))}
            </ul>
            <Sprig className="mt-10 w-44 text-sage" />
          </div>
          <div className="md:col-span-7">
            <h2 className="font-display text-3xl sm:text-4xl">{t("infoTitle")}</h2>
            <dl className="mt-8 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
              <InfoRow label={t("ages")} value={tx(info.ages, loc)} empty={tc("notConfigured")} />
              <InfoRow label={t("hours")} empty={tc("notConfigured")}
                value={hours.length ? groupHours(hours, loc).map((g) => `${g.label}: ${g.value ?? tf("closed")}`).join(" · ") : ""} />
              <InfoRow label={t("duration")} empty={tc("notConfigured")}
                value={visit ? visit.durations_minutes.map((m) => tc("minutes", { count: m })).join(" / ") : ""} />
              <InfoRow label={t("capacity")} empty={tc("notConfigured")}
                value={resource?.capacity_children ? t("capacityValue", { count: resource.capacity_children }) : ""} />
              <div className="grid gap-2 p-5 sm:grid-cols-3">
                <dt className="flex items-center gap-2 text-sm font-medium text-muted">{t("rates")} {rates.some((r) => r.is_demo) && <DemoTag label={td("badge")} />}</dt>
                <dd className="sm:col-span-2">
                  {rates.length ? (
                    <ul className="space-y-1.5">{rates.map((r) => (
                      <li key={r.id} className="flex justify-between gap-4"><span>{tx(r.label, loc)}</span><span className="tabular-nums font-medium">{formatQ(r.amount_cents)}</span></li>
                    ))}</ul>
                  ) : <span className="text-muted">{t("ratesEmpty")}</span>}
                </dd>
              </div>
              <InfoRow label={t("accompaniment")} value={tx(info.accompaniment, loc)} empty={tc("notConfigured")} />
              <InfoRow label={t("foodPolicy")} value={tx(info.food_policy, loc)} empty={tc("notConfigured")} />
            </dl>
          </div>
        </div>
      </section>

      {info.rules?.length ? (
        <section className="bg-sage/20 py-20">
          <div className="mx-auto max-w-7xl px-5 lg:px-8">
            <h2 className="font-display text-3xl sm:text-4xl">{t("rulesTitle")}</h2>
            <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {info.rules.map((r, i) => (
                <li key={i} className="reveal rounded-3xl bg-warm-white p-6">
                  <span className="font-display text-4xl text-sage">{String(i + 1).padStart(2, "0")}</span>
                  <p className="mt-3">{tx(r, loc)}</p>
                </li>
              ))}
            </ol>
            <p className="mt-8 text-sm text-muted">{t("disclaimer")}</p>
          </div>
        </section>
      ) : null}

      <section className="mx-auto max-w-3xl px-5 py-20 text-center">
        <h2 className="font-display text-4xl">{t("liveTitle")}</h2>
        <div className="mt-6 flex justify-center"><LiveStatusBadge status={live} /></div>
        <Link href="/reservations" className={buttonClass("primary", "lg", "mt-8")}>{t("bookCta")}</Link>
      </section>
    </>
  );
}

function InfoRow({ label, value, empty }: { label: string; value: string; empty: string }) {
  return (
    <div className="grid gap-2 p-5 sm:grid-cols-3">
      <dt className="text-sm font-medium text-muted">{label}</dt>
      <dd className="sm:col-span-2">{value || <span className="text-muted">{empty}</span>}</dd>
    </div>
  );
}

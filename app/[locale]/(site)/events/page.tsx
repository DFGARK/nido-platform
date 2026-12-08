import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PhotoFrame } from "@/components/branding/PhotoFrame";
import { DemoTag } from "@/components/ui/Badge";
import { RegisterForm } from "@/components/events/RegisterForm";
import { getFlags, getUpcomingEvents } from "@/features/site/queries";
import { formatQ } from "@/lib/currency";
import { fmtDate, fmtTime } from "@/lib/dates";
import { tx } from "@/lib/i18n/text";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/events">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("eventsTitle"), description: t("eventsDescription"), alternates: alternates(locale, "/events") };
}

export default async function EventsPage({ params }: PageProps<"/[locale]/events">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const loc = locale as "es" | "en";
  const t = await getTranslations("events");
  const tc = await getTranslations("common");
  const td = await getTranslations("demo");
  const [events, flags] = await Promise.all([getUpcomingEvents(30), getFlags()]);
  const canRegister = flags.workshops !== false;

  return (
    <section className="paper">
      <div className="mx-auto max-w-5xl px-5 pb-20 pt-10 lg:px-8">
        <h1 className="font-display text-5xl">{t("title")}</h1>
        <p className="mt-3 max-w-xl text-lg text-muted">{t("intro")}</p>
        {events.length === 0 ? (
          <p className="mt-10 rounded-2xl bg-surface-muted p-8 text-center text-muted">{t("empty")}</p>
        ) : (
          <ul className="mt-10 space-y-8">
            {events.map((e) => (
              <li key={e.id} id={e.slug} className="scroll-mt-28">
                <article className="grid gap-6 rounded-[28px] border border-line bg-surface p-5 shadow-soft sm:p-6 md:grid-cols-[260px_1fr]">
                  <PhotoFrame src={e.image_url} scene="space" shape="rounded" alt={tx(e.title, loc)} label={td("photoPending")} className="aspect-[4/3] w-full" />
                  <div className="flex flex-col">
                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                      <time dateTime={e.starts_at}>{fmtDate(e.starts_at, loc, { weekday: "long", day: "numeric", month: "long" })} · {fmtTime(e.starts_at, loc)}–{fmtTime(e.ends_at, loc)}</time>
                      {e.is_demo && <DemoTag label={td("badge")} />}
                    </div>
                    <h2 className="font-display mt-1 text-3xl">{tx(e.title, loc)}</h2>
                    <p className="mt-2 text-muted">{tx(e.description, loc)}</p>
                    <dl className="mt-4 flex gap-8 text-sm">
                      <div><dt className="text-muted">{t("price")}</dt><dd className="font-medium">{e.price_cents ? formatQ(e.price_cents) : tc("free")}</dd></div>
                      {e.remaining !== null && <div><dt className="text-muted">{t("spots")}</dt><dd className="font-medium">{tc("spotsLeft", { count: e.remaining })}</dd></div>}
                    </dl>
                    {canRegister && <div className="mt-5"><RegisterForm eventId={e.id} max={e.remaining ?? 20} /></div>}
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

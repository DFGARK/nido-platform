import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buttonClass } from "@/components/ui/Button";
import { DemoTag } from "@/components/ui/Badge";
import { PhotoFrame } from "@/components/branding/PhotoFrame";
import { Blob, Sprig, Squiggle } from "@/components/branding/Ornaments";
import { LiveStatusBadge } from "@/components/public/LiveStatusBadge";
import { FaqList } from "@/components/public/FaqList";
import { ContactBlock } from "@/components/public/ContactBlock";
import { EventCard } from "@/components/public/EventCard";
import {
  getBusiness, getFaqs, getFlags, getGallery, getPlayroomLiveStatus, getPublicSettings, getSection, getTestimonials, getUpcomingEvents, getBusinessHours,
} from "@/features/site/queries";
import { getCatalog } from "@/features/catalog/queries";
import { getPackages } from "@/features/events/queries";
import { getRates } from "@/features/reservations/queries";
import { formatQ } from "@/lib/currency";
import { tx } from "@/lib/i18n/text";
import { groupHours } from "@/components/layout/SiteFooter";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const td = await getTranslations("demo");
  const tc = await getTranslations("common");
  const loc = (await getLocale()) as "es" | "en";

  const [, hero, live, catalog, packages, rates, settings, faqs, gallery, events, testimonials, flags, hours] = await Promise.all([
    getBusiness(), getSection("home", "hero"), getPlayroomLiveStatus(), getCatalog(), getPackages(), getRates(), getPublicSettings(),
    getFaqs(), getGallery(), getUpcomingEvents(3), getTestimonials(), getFlags(), getBusinessHours(),
  ]);
  const featured = catalog.flatMap((c) => c.products).filter((p) => p.featured).slice(0, 4);
  const minPackage = packages.map((p) => p.base_price_cents).filter((x): x is number => x !== null).sort((a, b) => a - b)[0];
  const minRate = rates.filter((r) => r.kind.startsWith("child")).sort((a, b) => a.amount_cents - b.amount_cents)[0];
  const pending = td("photoPending");
  const hoursSummary = groupHours(hours, loc).filter((h) => h.value).slice(0, 2);

  return (
    <>
      {/* ---------------- HERO ---------------- */}
      <section className="paper relative overflow-hidden">
        <Blob className="absolute -left-24 top-28 h-72 w-72 text-sage/25" variant={2} />
        <Blob className="absolute -right-20 -top-16 h-80 w-80 text-honey/25" variant={3} />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-5 pb-16 pt-8 md:grid-cols-12 md:pb-24 md:pt-12 lg:px-8">
          <div className="md:col-span-6 lg:col-span-6 animate-rise">
            <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.28em] text-coffee/80">
              <Squiggle className="h-3 w-10 text-honey" /> {t("heroEyebrow")}
            </p>
            <h1 className="font-display mt-5 text-[2.9rem] font-medium leading-[0.98] text-ink sm:text-6xl lg:text-[5.2rem]"
              style={{ fontVariationSettings: '"SOFT" 80, "opsz" 144' }}>
              {tx(hero?.title, loc) || t("heroTitle")}
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-muted">{tx(hero?.subtitle, loc) || t("heroSubtitle")}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/reservations" className={buttonClass("primary", "lg")}>{t("ctaBook")}</Link>
              <Link href="/menu" className={buttonClass("secondary", "lg")}>{t("ctaMenu")}</Link>
            </div>
            <div className="mt-8"><LiveStatusBadge status={live} /></div>
          </div>
          <div className="relative md:col-span-6 lg:col-span-6">
            <div className="relative mx-auto aspect-[4/5] w-full max-w-md md:max-w-none">
              <PhotoFrame scene="playroom" shape="arch" alt={t("playTitle")} label={pending} priority className="absolute inset-y-0 left-[8%] right-0 shadow-lift" />
              <PhotoFrame scene="coffee" shape="circle" alt={t("enjoyTitle")} className="absolute -left-2 bottom-6 h-36 w-36 border-[6px] border-cream shadow-soft sm:h-44 sm:w-44" />
              <Sprig className="absolute -right-4 top-6 w-36 rotate-12 text-forest/50" />
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- JUEGA ---------------- */}
      <section aria-labelledby="play-title" className="relative mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28">
        <div className="grid items-center gap-12 md:grid-cols-12">
          <div className="reveal relative md:col-span-5">
            <PhotoFrame scene="space" shape="blob" alt={t("playTitle")} label={pending} className="aspect-square w-full" />
            <span className="absolute -bottom-5 right-6 rotate-[-4deg] rounded-2xl bg-sage px-5 py-3 font-display text-xl text-forest shadow-soft">{t("playKicker")}</span>
          </div>
          <div className="reveal md:col-span-6 md:col-start-7">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-forest">{t("playKicker")}</p>
            <h2 id="play-title" className="font-display mt-3 text-4xl leading-tight sm:text-5xl">{t("playTitle")}</h2>
            <p className="mt-5 max-w-lg text-lg text-muted">{t("playBody")}</p>
            <dl className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3">
              <div className="bg-surface p-4">
                <dt className="text-xs uppercase tracking-wider text-muted">{t("playAges")}</dt>
                <dd className="mt-1 font-medium">{tx(settings.playroom_info.ages, loc) || "—"}</dd>
              </div>
              <div className="bg-surface p-4">
                <dt className="text-xs uppercase tracking-wider text-muted">{t("playHours")}</dt>
                <dd className="mt-1 font-medium">{hoursSummary.length ? hoursSummary.map((h) => <span key={h.label} className="block text-sm">{h.label}: {h.value}</span>) : "—"}</dd>
              </div>
              <div className="bg-surface p-4">
                <dt className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted">{t("playRates")} {minRate?.is_demo && <DemoTag label={td("badge")} />}</dt>
                <dd className="mt-1 font-medium">{minRate ? `${formatQ(minRate.amount_cents)} · ${tx(minRate.label, loc)}` : "—"}</dd>
              </div>
            </dl>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/playroom" className={buttonClass("secondary")}>{t("playCta")}</Link>
              <Link href="/reservations" className={buttonClass("ghost")}>{t("ctaBook")} →</Link>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- DISFRUTA ---------------- */}
      <section aria-labelledby="enjoy-title" className="relative overflow-hidden bg-coffee py-20 text-warm-white lg:py-28">
        <Blob className="absolute -right-32 -top-24 h-96 w-96 text-warm-white/5" />
        <div className="relative mx-auto max-w-7xl px-5 lg:px-8">
          <div className="grid gap-10 md:grid-cols-12 md:items-end">
            <div className="reveal md:col-span-6">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-honey">{t("enjoyKicker")}</p>
              <h2 id="enjoy-title" className="font-display mt-3 text-4xl leading-tight sm:text-5xl">{t("enjoyTitle")}</h2>
            </div>
            <p className="reveal text-lg text-warm-white/75 md:col-span-5 md:col-start-8">{t("enjoyBody")}</p>
          </div>
          <h3 className="reveal mt-14 text-sm font-medium uppercase tracking-[0.2em] text-warm-white/60">{t("enjoyFeatured")}</h3>
          <ul className="no-scrollbar -mx-5 mt-5 flex snap-x gap-5 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
            {featured.map((p, i) => (
              <li key={p.id} className="reveal w-60 shrink-0 snap-start md:w-auto" style={{ transitionDelay: `${i * 60}ms` }}>
                <Link href="/menu" className="group block">
                  <PhotoFrame src={p.image_url} scene={i % 2 ? "food" : "coffee"} alt={tx(p.name, loc)} shape={i % 2 ? "rounded" : "arch"}
                    className="aspect-[4/5] w-full transition-transform duration-500 group-hover:-translate-y-1" sizes="(max-width: 768px) 60vw, 25vw" />
                  <div className="mt-4 flex items-baseline justify-between gap-3">
                    <span className="font-display text-xl">{tx(p.name, loc)}</span>
                    <span className="tabular-nums text-honey">{formatQ(p.price_cents)}</span>
                  </div>
                  {p.is_demo && <DemoTag label={td("badge")} className="mt-1 border-honey/40 bg-transparent text-honey" />}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-10 flex flex-wrap gap-2">
            {catalog.slice(0, 6).map((c) => (
              <Link key={c.id} href={{ pathname: "/menu", hash: c.slug }} className="rounded-full border border-warm-white/20 px-4 py-2 text-sm text-warm-white/85 hover:bg-warm-white/10">
                {tx(c.name, loc)}
              </Link>
            ))}
            <Link href="/menu" className={buttonClass("honey", "md", "ml-auto")}>{t("enjoyCta")}</Link>
          </div>
        </div>
      </section>

      {/* ---------------- CELEBRA ---------------- */}
      <section aria-labelledby="celebrate-title" className="relative overflow-hidden bg-[#f6e9e3] py-20 lg:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 md:grid-cols-12 lg:px-8">
          <div className="reveal order-2 md:order-1 md:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-coffee">{t("celebrateKicker")}</p>
            <h2 id="celebrate-title" className="font-display mt-3 text-4xl leading-tight sm:text-5xl">{t("celebrateTitle")}</h2>
            <p className="mt-5 text-lg text-muted">{t("celebrateBody")}</p>
            {minPackage !== undefined && (
              <p className="mt-6 flex items-center gap-2 text-sm text-muted">
                {t("packagesFrom")} <strong className="font-display text-2xl text-ink">{formatQ(minPackage)}</strong>
                {packages.some((p) => p.is_demo) && <DemoTag label={td("badge")} />}
              </p>
            )}
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/birthdays#quote" className={buttonClass("primary", "lg")}>{t("celebrateCta")}</Link>
              <Link href="/birthdays" className={buttonClass("secondary", "lg")}>{t("packagesCta")} →</Link>
            </div>
          </div>
          <div className="reveal relative order-1 md:order-2 md:col-span-6 md:col-start-7">
            <div className="grid grid-cols-5 grid-rows-6 gap-4" style={{ height: "min(80vw, 30rem)" }}>
              <PhotoFrame scene="celebrate" shape="rounded" alt={t("celebrateTitle")} label={pending} className="col-span-3 row-span-6" />
              <PhotoFrame scene="food" shape="arch" alt="" className="col-span-2 row-span-3" />
              <PhotoFrame scene="space" shape="rounded" alt="" className="col-span-2 row-span-3" />
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- GALERÍA ---------------- */}
      <section aria-labelledby="gallery-title" className="mx-auto max-w-7xl px-5 py-20 lg:px-8">
        <h2 id="gallery-title" className="reveal font-display text-3xl sm:text-4xl">{t("galleryTitle")}</h2>
        {gallery.length ? (
          <ul className="mt-8 columns-2 gap-4 md:columns-3">
            {gallery.slice(0, 9).map((g) => (
              <li key={g.id} className="reveal mb-4 break-inside-avoid">
                <PhotoFrame src={g.url} alt={tx(g.alt, loc) || tx(g.caption, loc)} className="aspect-[4/5] w-full" />
              </li>
            ))}
          </ul>
        ) : (
          <div className="reveal mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
            {(["playroom", "coffee", "celebrate", "food"] as const).map((s, i) => (
              <PhotoFrame key={s} scene={s} shape={i % 2 ? "arch" : "rounded"} alt="" className="aspect-[3/4] w-full" />
            ))}
            <p className="col-span-full text-sm text-muted">{t("galleryEmpty")}</p>
          </div>
        )}
      </section>

      {/* ---------------- PRÓXIMOS EVENTOS (oculto si no hay) ---------------- */}
      {flags.workshops && events.length > 0 && (
        <section aria-labelledby="events-title" className="mx-auto max-w-7xl px-5 pb-20 lg:px-8">
          <div className="flex items-end justify-between gap-4">
            <h2 id="events-title" className="reveal font-display text-3xl sm:text-4xl">{t("eventsTitle")}</h2>
            <Link href="/events" className="text-sm font-medium text-forest underline-offset-4 hover:underline">{tc("learnMore")} →</Link>
          </div>
          <ul className="mt-8 grid gap-6 md:grid-cols-3">
            {events.map((e) => <li key={e.id} className="reveal"><EventCard event={e} /></li>)}
          </ul>
        </section>
      )}

      {/* ---------------- TESTIMONIOS (solo reales y publicados) ---------------- */}
      {flags.testimonials && testimonials.length > 0 && (
        <section aria-labelledby="testimonials-title" className="mx-auto max-w-7xl px-5 pb-20 lg:px-8">
          <h2 id="testimonials-title" className="font-display text-3xl sm:text-4xl">{t("testimonialsTitle")}</h2>
          <ul className="mt-8 grid gap-6 md:grid-cols-3">
            {testimonials.map((q) => (
              <li key={q.id} className="rounded-3xl bg-surface p-6 shadow-soft">
                <blockquote className="font-display text-lg leading-snug">“{tx(q.body, loc)}”</blockquote>
                <p className="mt-4 text-sm text-muted">— {q.author_display}{q.source ? ` · ${q.source}` : ""}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---------------- FAQ ---------------- */}
      {faqs.length > 0 && (
        <section aria-labelledby="faq-title" className="bg-surface-muted/60 py-20">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 md:grid-cols-12 lg:px-8">
            <div className="md:col-span-4">
              <h2 id="faq-title" className="reveal font-display text-3xl sm:text-4xl">{t("faqTitle")}</h2>
              <Sprig className="mt-6 hidden w-40 text-sage md:block" />
            </div>
            <div className="md:col-span-8"><FaqList faqs={faqs.slice(0, 5)} locale={loc} /></div>
          </div>
        </section>
      )}

      {/* ---------------- CONTACTO ---------------- */}
      <section aria-labelledby="contact-title" className="mx-auto max-w-7xl px-5 pt-20 lg:px-8">
        <h2 id="contact-title" className="reveal font-display text-3xl sm:text-4xl">{t("contactTitle")}</h2>
        <div className="mt-8"><ContactBlock settings={settings} hours={hours} /></div>
      </section>
    </>
  );
}

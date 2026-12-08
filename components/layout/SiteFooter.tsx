import { getTranslations, getLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { NidoLogo } from "@/components/branding/Logo";
import { Sprig } from "@/components/branding/Ornaments";
import type { HoursRow, PublicSettings } from "@/features/site/queries";
import { WEEKDAYS } from "@/lib/dates";
import { whatsappLink } from "@/lib/integrations/whatsapp";

export function groupHours(rows: HoursRow[], locale: "es" | "en") {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const byDay = new Map<number, string>();
  for (const r of rows) byDay.set(r.weekday, [byDay.get(r.weekday), `${r.open_time}–${r.close_time}`].filter(Boolean).join(", "));
  const out: { label: string; value: string | null }[] = [];
  let i = 0;
  while (i < order.length) {
    const v = byDay.get(order[i]) ?? null;
    let j = i;
    while (j + 1 < order.length && (byDay.get(order[j + 1]) ?? null) === v) j++;
    const a = WEEKDAYS[locale][order[i]], b = WEEKDAYS[locale][order[j]];
    out.push({ label: i === j ? a : `${a} – ${b}`, value: v });
    i = j + 1;
  }
  return out;
}

export async function SiteFooter({ settings, hours, showEvents }: { settings: PublicSettings; hours: HoursRow[]; showEvents: boolean }) {
  const t = await getTranslations("footer");
  const tn = await getTranslations("nav");
  const tc = await getTranslations("common");
  const tct = await getTranslations("contact");
  const locale = (await getLocale()) as "es" | "en";
  const wa = whatsappLink(settings.contact.whatsapp, null);
  const grouped = groupHours(hours, locale);

  return (
    <footer className="relative mt-24 overflow-hidden bg-coffee text-warm-white">
      <Sprig className="absolute -right-6 top-6 w-64 text-warm-white/10" />
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 md:grid-cols-12 lg:px-8">
        <div className="md:col-span-4">
          <div className="inline-flex rounded-2xl bg-cream px-4 py-3"><NidoLogo /></div>
          <p className="mt-5 max-w-xs text-warm-white/80">{t("tagline")}</p>
          <p className="mt-3 max-w-xs text-sm text-warm-white/85">{t("bookingInfo")}</p>
        </div>
        <nav aria-label={t("explore")} className="md:col-span-2">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-honey">{t("explore")}</h2>
          <ul className="mt-4 space-y-2.5 text-warm-white/85">
            <li><Link className="hover:text-white" href="/playroom">{tn("playroom")}</Link></li>
            <li><Link className="hover:text-white" href="/menu">{tn("menu")}</Link></li>
            <li><Link className="hover:text-white" href="/birthdays">{tn("birthdays")}</Link></li>
            {showEvents && <li><Link className="hover:text-white" href="/events">{tn("events")}</Link></li>}
            <li><Link className="hover:text-white" href="/reservations">{tn("book")}</Link></li>
            <li><Link className="hover:text-white" href="/about">{tn("about")}</Link></li>
          </ul>
        </nav>
        <div className="md:col-span-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-honey">{t("hours")}</h2>
          {grouped.length ? (
            <dl className="mt-4 space-y-2 text-sm">
              {grouped.map((g) => (
                <div key={g.label} className="flex justify-between gap-4 border-b border-warm-white/10 pb-2">
                  <dt className="text-warm-white/85">{g.label}</dt>
                  <dd className="tabular-nums">{g.value ?? t("closed")}</dd>
                </div>
              ))}
            </dl>
          ) : <p className="mt-4 text-sm text-warm-white/85">{tc("notConfigured")}</p>}
        </div>
        <div className="md:col-span-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-honey">{t("visit")}</h2>
          <ul className="mt-4 space-y-2.5 text-sm text-warm-white/85">
            <li>{settings.contact.address ?? <span className="text-warm-white/85">{tct("address")}: {tc("notConfigured")}</span>}</li>
            <li>{wa ? <a className="underline-offset-4 hover:underline" href={wa} target="_blank" rel="noopener noreferrer">{tct("whatsapp")}</a>
              : <span className="text-warm-white/85">{tct("whatsapp")}: {tc("notConfigured")}</span>}</li>
            {settings.contact.email && <li><a className="hover:underline" href={`mailto:${settings.contact.email}`}>{settings.contact.email}</a></li>}
            {settings.social.instagram && <li><a className="hover:underline" href={settings.social.instagram} target="_blank" rel="noopener noreferrer">Instagram</a></li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-warm-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-6 text-xs text-warm-white/85 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <p>{t("rights", { year: new Date().getFullYear() })}</p>
          <p className="flex gap-5">
            <Link className="hover:text-white" href="/privacy">{t("privacy")}</Link>
            <Link className="hover:text-white" href="/terms">{t("terms")}</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}

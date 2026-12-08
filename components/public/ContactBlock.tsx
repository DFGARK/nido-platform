import { getLocale, getTranslations } from "next-intl/server";
import type { HoursRow, PublicSettings } from "@/features/site/queries";
import { whatsappLink } from "@/lib/integrations/whatsapp";
import { buttonClass } from "@/components/ui/Button";
import { groupHours } from "@/components/layout/SiteFooter";
import { Blob } from "@/components/branding/Ornaments";

/** Address / hours / channels. Shows "pending" instead of inventing data. */
export async function ContactBlock({ settings, hours }: { settings: PublicSettings; hours: HoursRow[] }) {
  const t = await getTranslations("contact");
  const tf = await getTranslations("footer");
  const tc = await getTranslations("common");
  const locale = (await getLocale()) as "es" | "en";
  const wa = whatsappLink(settings.contact.whatsapp, locale === "es" ? "Hola, Nido. " : "Hi Nido! ");
  const mapsUrl = settings.contact.maps_url ?? null;
  const grouped = groupHours(hours, locale);
  return (
    <div className="grid overflow-hidden rounded-[28px] border border-line bg-surface md:grid-cols-2">
      <div className="p-7 sm:p-10">
        <dl className="space-y-6">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">{t("address")}</dt>
            <dd className="mt-1.5 text-lg">{settings.contact.address ?? <span className="text-muted">{tc("notConfigured")}</span>}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">{tf("hours")}</dt>
            <dd className="mt-1.5">
              {grouped.length ? (
                <ul className="space-y-1">{grouped.map((g) => <li key={g.label} className="flex justify-between gap-6 tabular-nums"><span>{g.label}</span><span className="text-muted">{g.value ?? tf("closed")}</span></li>)}</ul>
              ) : <span className="text-muted">{tc("notConfigured")}</span>}
            </dd>
          </div>
        </dl>
        <div className="mt-6 flex flex-wrap gap-3 pt-2">
            {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("primary")}>{t("writeUs")} · WhatsApp</a>
              : <span className="text-sm text-muted">{t("whatsapp")}: {tc("notConfigured")}</span>}
            {settings.social.instagram && <a href={settings.social.instagram} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>Instagram</a>}
            {mapsUrl && <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("ghost")}>{t("directions")} →</a>}
        </div>
      </div>
      <div className="relative min-h-64 bg-sage/20">
        {settings.contact.maps_url ? (
          <iframe title={t("directions")} src={`https://www.google.com/maps?q=${encodeURIComponent(settings.contact.address ?? "")}&output=embed`}
            className="absolute inset-0 h-full w-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center p-8 text-center">
            <Blob className="absolute h-56 w-56 text-sage/30" />
            <p className="relative max-w-xs text-sm text-muted">{t("mapPending")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

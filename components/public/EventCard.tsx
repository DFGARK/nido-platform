import { getLocale, getTranslations } from "next-intl/server";
import type { UpcomingEvent } from "@/features/site/queries";
import { Link } from "@/i18n/navigation";
import { PhotoFrame } from "@/components/branding/PhotoFrame";
import { DemoTag } from "@/components/ui/Badge";
import { fmtDate, fmtTime } from "@/lib/dates";
import { formatQ } from "@/lib/currency";
import { tx } from "@/lib/i18n/text";

export async function EventCard({ event }: { event: UpcomingEvent }) {
  const locale = await getLocale();
  const t = await getTranslations("events");
  const tc = await getTranslations("common");
  const td = await getTranslations("demo");
  return (
    <article className="group flex h-full flex-col">
      <PhotoFrame src={event.image_url} scene="space" shape="rounded" alt={tx(event.title, locale)} className="aspect-[16/10] w-full" />
      <div className="mt-4 flex items-center gap-2 text-sm text-muted">
        <time dateTime={event.starts_at}>{fmtDate(event.starts_at, locale, { weekday: "short", day: "numeric", month: "short" })} · {fmtTime(event.starts_at, locale)}</time>
        {event.is_demo && <DemoTag label={td("badge")} />}
      </div>
      <h3 className="font-display mt-1 text-2xl">{tx(event.title, locale)}</h3>
      <p className="mt-2 line-clamp-2 text-muted">{tx(event.description, locale)}</p>
      <div className="mt-auto flex items-center justify-between pt-4 text-sm">
        <span className="font-medium">{event.price_cents ? formatQ(event.price_cents) : tc("free")}</span>
        {event.remaining !== null && <span className="text-muted">{tc("spotsLeft", { count: event.remaining })}</span>}
        <Link href={{ pathname: "/events", hash: event.slug }} className="font-medium text-forest underline-offset-4 hover:underline">{t("register")} →</Link>
      </div>
    </article>
  );
}

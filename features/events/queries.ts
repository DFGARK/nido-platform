import "server-only";
import { cache } from "react";
import { anon, query } from "@/lib/db";
import { getBusiness } from "@/features/site/queries";
import type { I18nText } from "@/lib/i18n/text";

export interface EventPackage {
  id: string; slug: string; name: I18nText; description: I18nText; base_price_cents: number | null; deposit_bps: number | null;
  duration_minutes: number; guests_included: number | null; children_included: number | null; adults_included: number | null;
  extra_child_cents: number | null; extra_adult_cents: number | null; includes: I18nText[]; restrictions: I18nText; is_demo: boolean; image_url: string | null;
}
export interface EventExtra { id: string; name: I18nText; description: I18nText; price_cents: number | null; pricing: "flat" | "per_child" | "per_guest"; is_demo: boolean }

export const getPackages = cache(async (): Promise<EventPackage[]> => {
  const b = await getBusiness();
  return query<EventPackage>(anon, `select p.id, p.slug, p.name, p.description, p.base_price_cents, p.deposit_bps, p.duration_minutes, p.guests_included,
    p.children_included, p.adults_included, p.extra_child_cents, p.extra_adult_cents, p.includes, p.restrictions, p.is_demo,
    (select m.url from public.media_assets m where m.id = p.image_id) as image_url
    from public.event_packages p where p.business_id = $1 and p.status = 'published' order by p.sort_order`, [b.id]);
});

export const getExtras = cache(async (): Promise<EventExtra[]> => {
  const b = await getBusiness();
  return query<EventExtra>(anon, "select id, name, description, price_cents, pricing, is_demo from public.event_extras where business_id = $1 and active order by sort_order", [b.id]);
});

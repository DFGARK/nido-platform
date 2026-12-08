import "server-only";
import { cache } from "react";
import { anon, query, rpc } from "@/lib/db";
import { env } from "@/lib/env";
import type { I18nText } from "@/lib/i18n/text";

export interface Business { id: string; slug: string; name: string; is_demo: boolean; timezone: string }

export const getBusiness = cache(async (): Promise<Business> => {
  const rows = await query<Business>(anon, "select id, slug, name, is_demo, timezone from public.businesses where slug = $1", [env.businessSlug]);
  if (!rows[0]) throw new Error(`Business '${env.businessSlug}' not found`);
  return rows[0];
});

export interface PublicSettings {
  business: { name?: string; tagline?: I18nText };
  contact: { address?: string | null; maps_url?: string | null; whatsapp?: string | null; phone?: string | null; email?: string | null };
  social: { instagram?: string | null; facebook?: string | null; tiktok?: string | null };
  playroom_info: { ages?: I18nText; accompaniment?: I18nText; food_policy?: I18nText; rules?: I18nText[] };
  policies: { cancellation?: I18nText; booking_terms?: I18nText };
  menu_notice: { allergy_notice?: I18nText };
  appearance: Record<string, unknown>;
}

export const getPublicSettings = cache(async (): Promise<PublicSettings> => {
  const b = await getBusiness();
  const rows = await query<{ key: string; value: Record<string, unknown> }>(anon,
    "select key, value from public.business_settings where business_id = $1 and is_public", [b.id]);
  const out: Record<string, unknown> = { business: {}, contact: {}, social: {}, playroom_info: {}, policies: {}, menu_notice: {}, appearance: {} };
  for (const r of rows) out[r.key] = r.value ?? {};
  return out as unknown as PublicSettings;
});

export const getFlags = cache(async (): Promise<Record<string, boolean>> => {
  const b = await getBusiness();
  const rows = await query<{ key: string; enabled: boolean }>(anon, "select key, enabled from public.feature_flags where business_id = $1", [b.id]);
  return Object.fromEntries(rows.map((r) => [r.key, r.enabled]));
});

export interface HoursRow { weekday: number; open_time: string; close_time: string }
export const getBusinessHours = cache(async (): Promise<HoursRow[]> => {
  const b = await getBusiness();
  return query<HoursRow>(anon,
    "select weekday, to_char(open_time, 'HH24:MI') as open_time, to_char(close_time, 'HH24:MI') as close_time from public.business_hours where business_id = $1 and resource_id is null order by weekday, open_time", [b.id]);
});

export const getSection = cache(async (page: string, key: string) => {
  const b = await getBusiness();
  const rows = await query<{ published: Record<string, I18nText> | null }>(anon,
    "select published from public.site_sections where business_id = $1 and page = $2 and key = $3 and visible", [b.id, page, key]);
  return rows[0]?.published ?? null;
});

export interface Faq { id: string; category: string; question: I18nText; answer: I18nText; is_demo: boolean }
export const getFaqs = cache(async (): Promise<Faq[]> => {
  const b = await getBusiness();
  return query<Faq>(anon, "select id, category, question, answer, is_demo from public.faqs where business_id = $1 and status = 'published' order by sort_order", [b.id]);
});

export interface Testimonial { id: string; author_display: string; body: I18nText; source: string | null }
export const getTestimonials = cache(async (): Promise<Testimonial[]> => {
  const b = await getBusiness();
  return query<Testimonial>(anon, "select id, author_display, body, source from public.testimonials where business_id = $1 and status = 'published' order by sort_order limit 6", [b.id]);
});

export interface GalleryItem { id: string; category: string; caption: I18nText; url: string | null; alt: I18nText; width: number | null; height: number | null }
export const getGallery = cache(async (): Promise<GalleryItem[]> => {
  const b = await getBusiness();
  return query<GalleryItem>(anon, `select g.id, g.category, g.caption, m.url, m.alt, m.width, m.height
    from public.gallery_items g join public.media_assets m on m.id = g.media_id
    where g.business_id = $1 and g.visible order by g.sort_order`, [b.id]);
});

export interface UpcomingEvent { id: string; slug: string; title: I18nText; description: I18nText; starts_at: string; ends_at: string; price_cents: number | null; remaining: number | null; is_demo: boolean; image_url: string | null }
export const getUpcomingEvents = cache(async (limit = 6): Promise<UpcomingEvent[]> => {
  const b = await getBusiness();
  return (await rpc<UpcomingEvent[]>(anon, "public.upcoming_public_events", [b.id, limit])) ?? [];
});

export type LiveStatus = { status: "available" | "limited" | "full" | "temporarily_closed" | "private_event" | "outside_hours"; remaining?: number | null } | null;
export async function getPlayroomLiveStatus(): Promise<LiveStatus> {
  const b = await getBusiness();
  return rpc<LiveStatus>(anon, "public.playroom_live_status", [b.id]);
}

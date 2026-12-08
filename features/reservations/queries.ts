import "server-only";
import { cache } from "react";
import { anon, query } from "@/lib/db";
import { getBusiness } from "@/features/site/queries";
import type { I18nText } from "@/lib/i18n/text";

export interface BookingType {
  id: string; key: string; name: I18nText; description: I18nText; durations_minutes: number[]; min_children: number; max_children: number;
  min_adults: number; max_adults: number; lead_time_minutes: number; max_days_ahead: number; hold_minutes: number; exclusive: boolean;
}
export interface Rate { id: string; booking_type_id: string; kind: string; label: I18nText; amount_cents: number; days: string; is_demo: boolean }
export interface Resource { key: string; name: I18nText; capacity_children: number | null; capacity_total: number | null }

export const getBookingTypes = cache(async (): Promise<BookingType[]> => {
  const b = await getBusiness();
  return query<BookingType>(anon, `select id, key, name, description, durations_minutes, min_children, max_children, min_adults, max_adults,
    lead_time_minutes, max_days_ahead, hold_minutes, exclusive from public.booking_types where business_id = $1 and active and public order by sort_order`, [b.id]);
});

export const getRates = cache(async (): Promise<Rate[]> => {
  const b = await getBusiness();
  return query<Rate>(anon, `select r.id, r.booking_type_id, r.kind, r.label, r.amount_cents, r.days, r.is_demo from public.booking_rates r
    join public.booking_types bt on bt.id = r.booking_type_id where bt.business_id = $1 and r.active and bt.active and bt.public order by r.amount_cents`, [b.id]);
});

export const getPlayroomResource = cache(async (): Promise<Resource | null> => {
  const b = await getBusiness();
  const r = await query<Resource>(anon, "select key, name, capacity_children, capacity_total from public.bookable_resources where business_id = $1 and key = 'playroom' and active", [b.id]);
  return r[0] ?? null;
});

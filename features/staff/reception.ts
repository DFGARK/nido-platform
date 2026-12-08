import "server-only";
import { query, type DbContext } from "@/lib/db";
import type { I18nText } from "@/lib/i18n/text";

export interface Visit { id: string; label: string; children: number; adults: number; checked_in_at: string; expected_end_at: string | null; reservation_code: string | null; over_capacity_override: boolean; notes: string | null }
export interface DayReservation {
  id: string; code: string; status: string; start_at: string; end_at: string; children: number; adults: number; contact_name: string; contact_phone: string;
  notes: string | null; type_name: I18nText; resource_key: string; hold_expires_at: string | null; source: string; price_estimate_cents: number | null; whatsapp_opened_at: string | null;
}
export interface ReceptionData { visits: Visit[]; reservations: DayReservation[]; capacity: { children: number | null; adults: number | null; total: number | null; hard: number | null } }

export async function receptionData(ctx: DbContext, businessId: string, day?: string): Promise<ReceptionData> {
  const tz = "America/Guatemala";
  const [visits, reservations, cap] = await Promise.all([
    query<Visit>(ctx, `select v.id, v.label, v.children, v.adults, v.checked_in_at, v.expected_end_at, r.code as reservation_code, v.over_capacity_override, v.notes
      from public.playroom_visits v left join public.reservations r on r.id = v.reservation_id
      where v.business_id = $1 and v.status = 'active' order by v.expected_end_at nulls last`, [businessId]),
    query<DayReservation>(ctx, `select r.id, r.code, r.status, r.start_at, r.end_at, r.children, r.adults, r.contact_name, r.contact_phone, r.notes,
        bt.name as type_name, br.key as resource_key, r.hold_expires_at, r.source, r.price_estimate_cents, r.whatsapp_opened_at
      from public.reservations r join public.booking_types bt on bt.id = r.booking_type_id join public.bookable_resources br on br.id = r.resource_id
      where r.business_id = $1 and (r.start_at at time zone '${tz}')::date = coalesce($2::date, (now() at time zone '${tz}')::date)
        and r.status not in ('draft') order by r.start_at`, [businessId, day ?? null]),
    query<{ children: number | null; adults: number | null; total: number | null; hard: number | null }>(ctx,
      "select capacity_children as children, capacity_adults as adults, capacity_total as total, hard_max_total as hard from public.bookable_resources where business_id = $1 and key = 'playroom'", [businessId]),
  ]);
  return { visits, reservations, capacity: cap[0] ?? { children: null, adults: null, total: null, hard: null } };
}

import "server-only";
import { query, type DbContext } from "@/lib/db";

export async function settingsData(ctx: DbContext, b: string) {
  const [settings, flags, hours, special, resources, types] = await Promise.all([
    query<{ key: string; value: Record<string, unknown>; updated_at: string }>(ctx, "select key, value, updated_at from public.business_settings where business_id = $1", [b]),
    query<{ key: string; enabled: boolean; description: string }>(ctx, "select key, enabled, description from public.feature_flags where business_id = $1 order by key", [b]),
    query<{ id: string; weekday: number; open_time: string; close_time: string; resource_id: string | null }>(ctx,
      "select id, weekday, to_char(open_time, 'HH24:MI') as open_time, to_char(close_time, 'HH24:MI') as close_time, resource_id from public.business_hours where business_id = $1 order by weekday, open_time", [b]),
    query<{ id: string; day: string; closed: boolean; open_time: string | null; close_time: string | null; note: string | null; resource: string | null }>(ctx,
      `select s.id, to_char(s.day, 'YYYY-MM-DD') as day, s.closed, to_char(s.open_time, 'HH24:MI') as open_time, to_char(s.close_time, 'HH24:MI') as close_time,
        s.note->>'es' as note, r.name->>'es' as resource
       from public.special_hours s left join public.bookable_resources r on r.id = s.resource_id where s.business_id = $1 and s.day >= current_date - 1 order by s.day`, [b]),
    query<{ id: string; key: string; name: string; capacity_children: number | null; capacity_adults: number | null; capacity_total: number | null; hard_max_total: number | null; show_exact_spots: boolean }>(ctx,
      "select id, key, name->>'es' as name, capacity_children, capacity_adults, capacity_total, hard_max_total, show_exact_spots from public.bookable_resources where business_id = $1 and active order by key", [b]),
    query<{ id: string; key: string; name: string; durations: number[]; slot_interval_minutes: number; hold_minutes: number; lead_time_minutes: number; max_days_ahead: number; max_children: number; public: boolean; active: boolean;
      rates: { id: string; kind: string; label: string; amount_cents: number; days: string; active: boolean; is_demo: boolean }[] }>(ctx,
      `select bt.id, bt.key, bt.name->>'es' as name, bt.durations_minutes as durations, bt.slot_interval_minutes, bt.hold_minutes, bt.lead_time_minutes, bt.max_days_ahead,
        bt.max_children, bt.public, bt.active,
        coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'label', r.label->>'es', 'amount_cents', r.amount_cents, 'days', r.days, 'active', r.active, 'is_demo', r.is_demo) order by r.kind, r.days)
          from public.booking_rates r where r.booking_type_id = bt.id), '[]') as rates
       from public.booking_types bt where bt.business_id = $1 order by bt.sort_order`, [b]),
  ]);
  return { settings: Object.fromEntries(settings.map((s) => [s.key, s.value])) as Record<string, Record<string, unknown>>, flags, hours, special, resources, types };
}

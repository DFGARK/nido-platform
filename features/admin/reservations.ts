import "server-only";
import { query, type DbContext } from "@/lib/db";

const TZ = "America/Guatemala";

export interface ResRow {
  id: string; code: string; status: string; start_at: string; end_at: string; children: number; adults: number; contact_name: string; contact_phone: string;
  type_name: string; source: string; price_estimate_cents: number | null; hold_expires_at: string | null; is_demo: boolean;
}

export async function listReservations(ctx: DbContext, b: string, f: { from: string; to: string; status?: string; type?: string; q?: string; page?: number }) {
  const page = Math.max(1, f.page ?? 1);
  const rows = await query<ResRow & { total: number }>(ctx, `
    select r.id, r.code, r.status, r.start_at, r.end_at, r.children, r.adults, r.contact_name, r.contact_phone, bt.name->>'es' as type_name,
      r.source, r.price_estimate_cents, r.hold_expires_at, r.is_demo, count(*) over()::int as total
    from public.reservations r join public.booking_types bt on bt.id = r.booking_type_id
    where r.business_id = $1 and r.status <> 'draft'
      and (r.start_at at time zone '${TZ}')::date between $2::date and $3::date
      and ($4::text is null or r.status = $4) and ($5::text is null or bt.key = $5)
      and ($6::text is null or r.code ilike '%' || $6 || '%' or r.contact_name ilike '%' || $6 || '%'
        or regexp_replace(r.contact_phone, '\\D', '', 'g') like '%' || regexp_replace($6, '\\D', '', 'g') || '%' and length(regexp_replace($6, '\\D', '', 'g')) >= 4)
    order by r.start_at limit 50 offset $7`, [b, f.from, f.to, f.status || null, f.type || null, f.q?.trim() || null, (page - 1) * 50]);
  return { rows, total: rows[0]?.total ?? 0, page };
}

/** Per-day counts for a calendar strip (children booked vs capacity). */
export async function dayLoad(ctx: DbContext, b: string, from: string, to: string) {
  return query<{ day: string; reservations: number; children: number; pending: number }>(ctx, `
    select to_char((r.start_at at time zone '${TZ}')::date, 'YYYY-MM-DD') as day, count(*)::int as reservations,
      coalesce(sum(r.children), 0)::int as children, count(*) filter (where r.status = 'pending')::int as pending
    from public.reservations r where r.business_id = $1 and r.status in ('pending','confirmed','checked_in','in_progress','completed')
      and (r.start_at at time zone '${TZ}')::date between $2::date and $3::date
    group by 1 order by 1`, [b, from, to]);
}

export interface ResDetail extends ResRow {
  contact_email: string | null; notes: string | null; cancel_reason: string | null; whatsapp_opened_at: string | null; created_at: string;
  confirmed_at: string | null; type_key: string; durations: number[]; resource_name: string; customer_id: string | null;
  history: { from_status: string | null; to_status: string; reason: string | null; created_at: string; actor: string | null }[];
}

export async function getReservation(ctx: DbContext, b: string, id: string): Promise<ResDetail | null> {
  const r = await query<ResDetail>(ctx, `
    select r.id, r.code, r.status, r.start_at, r.end_at, r.children, r.adults, r.contact_name, r.contact_phone, r.contact_email, r.notes, r.cancel_reason,
      bt.name->>'es' as type_name, bt.key as type_key, bt.durations_minutes as durations, br.name->>'es' as resource_name, r.source,
      r.price_estimate_cents, r.hold_expires_at, r.is_demo, r.whatsapp_opened_at, r.created_at, r.confirmed_at, r.customer_id,
      coalesce((select jsonb_agg(jsonb_build_object('from_status', h.from_status, 'to_status', h.to_status, 'reason', h.reason, 'created_at', h.created_at,
        'actor', p.full_name) order by h.created_at desc) from public.reservation_status_history h left join public.profiles p on p.id = h.actor_user_id
        where h.reservation_id = r.id), '[]') as history
    from public.reservations r join public.booking_types bt on bt.id = r.booking_type_id join public.bookable_resources br on br.id = r.resource_id
    where r.id = $1 and r.business_id = $2`, [id, b]);
  return r[0] ?? null;
}

export async function staffBookingTypes(ctx: DbContext, b: string) {
  return query<{ id: string; key: string; name: string; durations: number[]; exclusive: boolean; public: boolean; min_children: number; max_children: number; min_adults: number; max_adults: number }>(ctx, `
    select id, key, name->>'es' as name, durations_minutes as durations, exclusive, public, min_children, max_children, min_adults, max_adults
    from public.booking_types where business_id = $1 and active order by sort_order`, [b]);
}

export interface BlockRow { id: string; starts_at: string; ends_at: string; kind: string; capacity_reduction: number | null; reason: string | null; resource: string | null; event: boolean; conflicts: number }

export async function listBlocks(ctx: DbContext, b: string) {
  const [blocks, resources] = await Promise.all([
    query<BlockRow>(ctx, `
      select a.id, a.starts_at, a.ends_at, a.kind, a.capacity_reduction, a.reason, br.name->>'es' as resource, a.event_booking_id is not null as event,
        (select count(*)::int from public.reservations r where r.business_id = a.business_id and (a.resource_id is null or r.resource_id = a.resource_id)
          and r.status in ('pending','confirmed') and r.start_at < a.ends_at and r.end_at > a.starts_at) as conflicts
      from public.availability_blocks a left join public.bookable_resources br on br.id = a.resource_id
      where a.business_id = $1 and a.ends_at > now() - interval '1 day' order by a.starts_at`, [b]),
    query<{ id: string; name: string }>(ctx, "select id, name->>'es' as name from public.bookable_resources where business_id = $1 and active order by key", [b]),
  ]);
  return { blocks, resources };
}

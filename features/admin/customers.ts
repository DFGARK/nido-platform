import "server-only";
import { query, type DbContext } from "@/lib/db";

export interface CustomerRow { id: string; full_name: string; phone: string | null; email: string | null; marketing_consent: boolean; is_demo: boolean; created_at: string; reservations: number; events: number; last_visit: string | null }

export async function listCustomers(ctx: DbContext, b: string, f: { q?: string; consent?: string; page?: number }) {
  const page = Math.max(1, f.page ?? 1);
  const q = f.q?.trim() || null;
  const rows = await query<CustomerRow & { total: number }>(ctx, `
    select c.id, c.full_name, c.phone, c.email, c.marketing_consent, c.is_demo, c.created_at,
      (select count(*)::int from public.reservations r where r.customer_id = c.id) as reservations,
      (select count(*)::int from public.event_inquiries e where e.customer_id = c.id) as events,
      (select max(r.start_at) from public.reservations r where r.customer_id = c.id and r.status in ('completed','checked_in','in_progress')) as last_visit,
      count(*) over()::int as total
    from public.customers c
    where c.business_id = $1 and ($2::text is null or c.full_name ilike '%' || $2 || '%' or c.email ilike '%' || $2 || '%'
      or (length(regexp_replace($2, '\\D', '', 'g')) >= 4 and c.phone_normalized like '%' || regexp_replace($2, '\\D', '', 'g') || '%'))
      and ($3::text is null or c.marketing_consent = ($3 = 'yes'))
    order by c.created_at desc limit 50 offset $4`, [b, q, f.consent || null, (page - 1) * 50]);
  return { rows, total: rows[0]?.total ?? 0, page };
}

export interface CustomerDetail extends CustomerRow {
  admin_notes: string | null;
  consents: { kind: string; granted: boolean; version: string | null; created_at: string }[];
  history: { kind: "reservation" | "event"; id: string; code: string; status: string; at: string; detail: string }[];
}

export async function getCustomer(ctx: DbContext, b: string, id: string) {
  const r = await query<CustomerDetail>(ctx, `
    select c.id, c.full_name, c.phone, c.email, c.marketing_consent, c.is_demo, c.created_at, c.admin_notes, 0 as reservations, 0 as events, null as last_visit,
      coalesce((select jsonb_agg(jsonb_build_object('kind', k.kind, 'granted', k.granted, 'version', k.version, 'created_at', k.created_at) order by k.created_at desc)
        from public.customer_consents k where k.customer_id = c.id), '[]') as consents,
      coalesce((select jsonb_agg(x order by x->>'at' desc) from (
        select jsonb_build_object('kind', 'reservation', 'id', r.id, 'code', r.code, 'status', r.status, 'at', r.start_at, 'detail', bt.name->>'es') as x
          from public.reservations r join public.booking_types bt on bt.id = r.booking_type_id where r.customer_id = c.id
        union all
        select jsonb_build_object('kind', 'event', 'id', e.id, 'code', e.code, 'status', e.status, 'at', e.starts_at, 'detail', coalesce(p.name->>'es', 'Evento'))
          from public.event_inquiries e left join public.event_packages p on p.id = e.package_id where e.customer_id = c.id) t), '[]') as history
    from public.customers c where c.id = $1 and c.business_id = $2`, [id, b]);
  return r[0] ?? null;
}

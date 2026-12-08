import "server-only";
import { query, type DbContext } from "@/lib/db";
import { can } from "@/lib/auth/session";
import type { Session } from "@/lib/auth/types";

export async function dashboard(ctx: DbContext, s: Session & { staff: NonNullable<Session["staff"]> }) {
  const b = s.staff.business_id;
  const tz = "America/Guatemala";
  const day = `(now() at time zone '${tz}')::date`;
  const inDay = (col: string) => `(${col} at time zone '${tz}')::date = ${day}`;
  const [ops] = await query<{ active_orders: number; pending_approval: number; open_tables: number; requests: number }>(ctx, `
    select (select count(*)::int from public.orders where business_id = $1 and status in ('new','accepted','in_preparation','ready')) as active_orders,
      (select count(*)::int from public.orders where business_id = $1 and status = 'pending_acceptance') as pending_approval,
      (select count(*)::int from public.table_sessions where business_id = $1 and status = 'open') as open_tables,
      (select count(*)::int from public.service_requests where business_id = $1 and status = 'pending') as requests`, [b]);
  const sales = can(s, "finance.view") ? (await query<{ today: number; orders: number; yesterday: number }>(ctx, `
    select coalesce(sum(case when ${inDay("created_at")} then case kind when 'refund' then -amount_cents else amount_cents end end), 0)::bigint as today,
      coalesce(sum(case when (created_at at time zone '${tz}')::date = ${day} - 1 then case kind when 'refund' then -amount_cents else amount_cents end end), 0)::bigint as yesterday,
      (select count(*)::int from public.orders where business_id = $1 and ${inDay("created_at")} and status <> 'cancelled') as orders
    from public.payments where business_id = $1 and status = 'valid'`, [b]))[0] : null;
  const res = can(s, "reservations.view") ? await query<{ id: string; code: string; status: string; start_at: string; children: number; adults: number; contact_name: string; type_name: { es: string } }>(ctx, `
    select r.id, r.code, r.status, r.start_at, r.children, r.adults, r.contact_name, bt.name as type_name
    from public.reservations r join public.booking_types bt on bt.id = r.booking_type_id
    where r.business_id = $1 and ${inDay("r.start_at")} and r.status in ('pending','confirmed','checked_in','in_progress') order by r.start_at limit 12`, [b]) : null;
  const playroom = can(s, "reservations.view") ? (await query<{ children: number; adults: number; capacity: number | null }>(ctx, `
    select coalesce(sum(v.children), 0)::int as children, coalesce(sum(v.adults), 0)::int as adults,
      (select capacity_children from public.bookable_resources where business_id = $1 and key = 'playroom') as capacity
    from public.playroom_visits v where v.business_id = $1 and v.status = 'active'`, [b]))[0] : null;
  const inquiries = can(s, "events.manage") ? (await query<{ n: number }>(ctx,
    "select count(*)::int as n from public.event_inquiries where business_id = $1 and status in ('received','in_review')", [b]))[0].n : null;
  const lowStock = can(s, "inventory.view") ? await query<{ name: string; quantity: string; min_quantity: string; unit: string }>(ctx,
    "select name, quantity, min_quantity, unit from public.inventory_items where business_id = $1 and active and quantity <= min_quantity order by quantity / nullif(min_quantity, 0) nulls first limit 6", [b]) : null;
  const top = can(s, "reports.view") ? await query<{ name: { es: string }; qty: number }>(ctx, `
    select i.name_snapshot as name, sum(i.quantity)::int as qty from public.order_items i join public.orders o on o.id = i.order_id
    where o.business_id = $1 and o.created_at > now() - interval '7 days' and i.status <> 'cancelled'
    group by 1 order by 2 desc limit 5`, [b]) : null;
  return { ops, sales, res, playroom, inquiries, lowStock, top };
}

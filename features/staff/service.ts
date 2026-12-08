import "server-only";
import { query, type DbContext } from "@/lib/db";

export interface ServiceTable {
  id: string; label: string; capacity: number; service_status: string; grid_x: number; grid_y: number; area: string | null; public_token: string;
  session: null | { id: string; access_code: string | null; opened_at: string; guests: number | null; require_first_approval: boolean; first_order_approved: boolean;
    total_cents: number; paid_cents: number; orders: number; active_orders: number; ready_orders: number; pending_approval: number };
}
export interface ServiceRequest { id: string; kind: string; created_at: string; table_label: string; table_id: string }

export async function serviceTables(ctx: DbContext, businessId: string): Promise<ServiceTable[]> {
  return query<ServiceTable>(ctx, `
    select t.id, t.label, t.capacity, t.service_status, t.grid_x, t.grid_y, a.name->>'es' as area, t.public_token,
      (select jsonb_build_object('id', s.id, 'access_code', s.access_code, 'opened_at', s.opened_at, 'guests', s.guests,
         'require_first_approval', s.require_first_approval, 'first_order_approved', s.first_order_approved,
         'total_cents', coalesce(sum(o.total_cents) filter (where o.status <> 'cancelled'), 0),
         'paid_cents', coalesce(sum(o.paid_cents), 0), 'orders', count(o.id),
         'active_orders', count(o.id) filter (where o.status in ('new','accepted','in_preparation','ready')),
         'ready_orders', count(o.id) filter (where o.status = 'ready'),
         'pending_approval', count(o.id) filter (where o.status = 'pending_acceptance'))
       from public.table_sessions s left join public.orders o on o.table_session_id = s.id
       where s.table_id = t.id and s.status = 'open' group by s.id) as session
    from public.dining_tables t left join public.dining_areas a on a.id = t.area_id
    where t.business_id = $1 and t.active order by length(t.label), t.label`, [businessId]);
}

export async function pendingRequests(ctx: DbContext, businessId: string): Promise<ServiceRequest[]> {
  return query<ServiceRequest>(ctx, `select r.id, r.kind, r.created_at, t.label as table_label, t.id as table_id from public.service_requests r
    join public.dining_tables t on t.id = r.table_id where r.business_id = $1 and r.status = 'pending' order by r.created_at`, [businessId]);
}

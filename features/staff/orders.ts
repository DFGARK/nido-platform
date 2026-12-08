import "server-only";
import { query, type DbContext } from "@/lib/db";
import type { I18nText } from "@/lib/i18n/text";

export interface BoardItem {
  id: string; order_id: string; name: I18nText; quantity: number; notes: string | null; status: string; station_key: string | null;
  modifiers: I18nText[]; created_at: string; started_at: string | null; ready_at: string | null; cancel_reason: string | null;
}
export interface BoardOrder {
  id: string; code: string; status: string; source: string; table_label: string | null; notes: string | null;
  created_at: string; accepted_at: string | null; ready_at: string | null; total_cents: number; payment_status: string; items: BoardItem[];
}

/** Active orders with items (kitchen/service/admin). RLS limits rows to staff with orders.view or kitchen.operate. */
export async function activeOrders(ctx: DbContext, businessId: string, opts: { statuses?: string[]; sinceHours?: number } = {}): Promise<BoardOrder[]> {
  const statuses = opts.statuses ?? ["pending_acceptance", "new", "accepted", "in_preparation", "ready"];
  return query<BoardOrder>(ctx, `
    select o.id, o.code, o.status, o.source, case when t.kind = 'counter' then null else t.label end as table_label, o.notes, o.created_at, o.accepted_at, o.ready_at, o.total_cents, o.payment_status,
      coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'order_id', i.order_id, 'name', i.name_snapshot, 'quantity', i.quantity,
        'notes', i.notes, 'status', i.status, 'station_key', st.key, 'created_at', i.created_at, 'started_at', i.started_at, 'ready_at', i.ready_at,
        'cancel_reason', i.cancel_reason,
        'modifiers', (select coalesce(jsonb_agg(m.name_snapshot), '[]'::jsonb) from public.order_item_modifiers m where m.order_item_id = i.id))
        order by i.created_at) from public.order_items i left join public.preparation_stations st on st.id = i.station_id where i.order_id = o.id), '[]'::jsonb) as items
    from public.orders o left join public.dining_tables t on t.id = o.table_id
    where o.business_id = $1 and o.status = any($2::text[]) and o.created_at > now() - make_interval(hours => $3)
    order by o.created_at`, [businessId, statuses, opts.sinceHours ?? 24]);
}

export interface Station { key: string; name: I18nText }
export async function stations(ctx: DbContext, businessId: string) {
  return query<Station>(ctx, "select key, name from public.preparation_stations where business_id = $1 and active order by sort_order", [businessId]);
}

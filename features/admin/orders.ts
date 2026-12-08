import "server-only";
import { query, type DbContext } from "@/lib/db";
import type { I18nText } from "@/lib/i18n/text";

export interface OrderRow { id: string; code: string; status: string; payment_status: string; source: string; table_label: string | null; total_cents: number; paid_cents: number; created_at: string; items: number }

export async function listOrders(ctx: DbContext, b: string, f: { status?: string; source?: string; day?: string; q?: string; page?: number }) {
  const page = Math.max(1, f.page ?? 1);
  const rows = await query<OrderRow & { total: number }>(ctx, `
    select o.id, o.code, o.status, o.payment_status, o.source, case when t.kind = 'counter' then 'Mostrador' else t.label end as table_label,
      o.total_cents, o.paid_cents, o.created_at, (select count(*)::int from public.order_items i where i.order_id = o.id) as items, count(*) over()::int as total
    from public.orders o left join public.dining_tables t on t.id = o.table_id
    where o.business_id = $1
      and ($2::text is null or o.status = $2) and ($3::text is null or o.source = $3)
      and ($4::date is null or (o.created_at at time zone 'America/Guatemala')::date = $4::date)
      and ($5::text is null or o.code ilike '%' || $5 || '%' or t.label ilike $5)
    order by o.created_at desc limit 50 offset $6`, [b, f.status || null, f.source || null, f.day || null, f.q || null, (page - 1) * 50]);
  return { rows, total: rows[0]?.total ?? 0, page };
}

export interface OrderDetail extends OrderRow {
  notes: string | null; cancel_reason: string | null; subtotal_cents: number; discount_cents: number;
  lines: { id: string; name: I18nText; quantity: number; unit_price_cents: number; line_total_cents: number; status: string; notes: string | null; cancel_reason: string | null; modifiers: I18nText[] }[];
  history: { from_status: string | null; to_status: string; reason: string | null; created_at: string; actor: string | null; item: I18nText | null }[];
  payments: { code: string; method_key: string; amount_cents: number; status: string; kind: string; created_at: string }[];
}

export async function getOrder(ctx: DbContext, b: string, id: string): Promise<OrderDetail | null> {
  const rows = await query<OrderDetail>(ctx, `
    select o.id, o.code, o.status, o.payment_status, o.source, t.label as table_label, o.total_cents, o.paid_cents, o.created_at, o.notes, o.cancel_reason,
      o.subtotal_cents, o.discount_cents, 0 as items,
      (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name_snapshot, 'quantity', i.quantity, 'unit_price_cents', i.unit_price_cents,
        'line_total_cents', i.line_total_cents, 'status', i.status, 'notes', i.notes, 'cancel_reason', i.cancel_reason,
        'modifiers', (select coalesce(jsonb_agg(m.name_snapshot), '[]'::jsonb) from public.order_item_modifiers m where m.order_item_id = i.id)) order by i.created_at), '[]'::jsonb)
        from public.order_items i where i.order_id = o.id) as lines,
      (select coalesce(jsonb_agg(jsonb_build_object('from_status', h.from_status, 'to_status', h.to_status, 'reason', h.reason, 'created_at', h.created_at,
        'actor', (select sm.display_name from public.staff_members sm where sm.user_id = h.actor_user_id and sm.business_id = o.business_id limit 1),
        'item', (select i.name_snapshot from public.order_items i where i.id = h.order_item_id)) order by h.created_at), '[]'::jsonb)
        from public.order_status_history h where h.order_id = o.id) as history,
      (select coalesce(jsonb_agg(jsonb_build_object('code', p.code, 'method_key', p.method_key, 'amount_cents', a.amount_cents, 'status', p.status, 'kind', p.kind, 'created_at', p.created_at) order by p.created_at), '[]'::jsonb)
        from public.payment_allocations a join public.payments p on p.id = a.payment_id where a.order_id = o.id) as payments
    from public.orders o left join public.dining_tables t on t.id = o.table_id where o.business_id = $1 and o.id = $2`, [b, id]);
  return rows[0] ?? null;
}

import "server-only";
import { query, type DbContext } from "@/lib/db";
import type { I18nText } from "@/lib/i18n/text";

export interface PosMethod { key: string; name: I18nText; is_cash: boolean }
export interface CashState { register: { id: string; name: string } | null; session: null | { id: string; opening_cents: number; opened_at: string; expected_cents: number; movements: { kind: string; amount_cents: number; reason: string | null; created_at: string }[] } }
export interface Account {
  session_id: string; table_label: string; opened_at: string; total_cents: number; paid_cents: number; due_cents: number;
  orders: { id: string; code: string; status: string; payment_status: string; subtotal_cents: number; discount_cents: number; total_cents: number; paid_cents: number;
    items: { name: I18nText; quantity: number; line_total_cents: number; status: string }[] }[];
}
export interface PaymentRow { id: string; code: string; method_key: string; kind: string; amount_cents: number; tip_cents: number; status: string; created_at: string; table_label: string | null; void_reason: string | null }

export async function posData(ctx: DbContext, businessId: string) {
  const [methods, registers, accounts, payments] = await Promise.all([
    query<PosMethod>(ctx, "select key, name, is_cash from public.payment_methods where business_id = $1 and active order by sort_order", [businessId]),
    query<{ id: string; name: string }>(ctx, "select id, name from public.cash_registers where business_id = $1 and active order by name limit 1", [businessId]),
    query<Account>(ctx, `
      select s.id as session_id, t.label as table_label, s.opened_at,
        coalesce(sum(o.total_cents) filter (where o.status <> 'cancelled'), 0)::bigint as total_cents,
        coalesce(sum(o.paid_cents), 0)::bigint as paid_cents,
        coalesce(sum(o.total_cents - o.paid_cents) filter (where o.status <> 'cancelled' and o.payment_status in ('pending','partial')), 0)::bigint as due_cents,
        coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'code', o.code, 'status', o.status, 'payment_status', o.payment_status,
          'subtotal_cents', o.subtotal_cents, 'discount_cents', o.discount_cents, 'total_cents', o.total_cents, 'paid_cents', o.paid_cents,
          'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name_snapshot, 'quantity', i.quantity, 'line_total_cents', i.line_total_cents, 'status', i.status) order by i.created_at), '[]'::jsonb)
                    from public.order_items i where i.order_id = o.id)) order by o.created_at) filter (where o.id is not null), '[]'::jsonb) as orders
      from public.table_sessions s join public.dining_tables t on t.id = s.table_id left join public.orders o on o.table_session_id = s.id
      where s.business_id = $1 and s.status = 'open' and t.kind = 'table' group by s.id, t.label order by length(t.label), t.label`, [businessId]),
    query<PaymentRow>(ctx, `select p.id, p.code, p.method_key, p.kind, p.amount_cents, p.tip_cents, p.status, p.created_at, p.void_reason,
        case when t.kind = 'counter' then 'Mostrador' else t.label end as table_label
      from public.payments p left join public.table_sessions s on s.id = p.table_session_id left join public.dining_tables t on t.id = s.table_id
      where p.business_id = $1 and p.created_at > now() - interval '18 hours' order by p.created_at desc limit 50`, [businessId]),
  ]);
  const register = registers[0] ?? null;
  let session: CashState["session"] = null;
  if (register) {
    const rows = await query<NonNullable<CashState["session"]>>(ctx, `
      select cs.id, cs.opening_cents, cs.opened_at,
        (select coalesce(sum(amount_cents), 0) from public.cash_movements m where m.cash_session_id = cs.id)::bigint as expected_cents,
        (select coalesce(jsonb_agg(jsonb_build_object('kind', m.kind, 'amount_cents', m.amount_cents, 'reason', m.reason, 'created_at', m.created_at) order by m.created_at desc), '[]'::jsonb)
          from public.cash_movements m where m.cash_session_id = cs.id) as movements
      from public.cash_sessions cs where cs.register_id = $1 and cs.status = 'open' limit 1`, [register.id]);
    session = rows[0] ?? null;
  }
  return { methods, cash: { register, session } as CashState, accounts, payments };
}

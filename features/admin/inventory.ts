import "server-only";
import { query, type DbContext } from "@/lib/db";

export interface InvItem { id: string; name: string; unit: string; quantity: number; min_quantity: number; unit_cost_cents: number | null; supplier_id: string | null; supplier: string | null; allow_negative: boolean; active: boolean; is_demo: boolean }
export interface InvProduct { id: string; name: string; stock_qty: number | null; stock_min: number | null; sold_out: boolean }
export interface InvMovement { id: string; created_at: string; kind: string; quantity: number; unit: string | null; target: string; reason: string | null; actor: string | null; order_code: string | null }
export interface Recipe { product_id: string; product: string; notes: string | null; ingredients: { item_id: string; quantity: number }[] }

export async function inventoryData(ctx: DbContext, b: string) {
  const [items, products, suppliers, flags] = await Promise.all([
    query<InvItem>(ctx, `select i.id, i.name, i.unit, i.quantity::float8 as quantity, i.min_quantity::float8 as min_quantity, i.unit_cost_cents, i.supplier_id,
        s.name as supplier, i.allow_negative, i.active, i.is_demo
      from public.inventory_items i left join public.suppliers s on s.id = i.supplier_id where i.business_id = $1 order by i.active desc, i.name`, [b]),
    query<InvProduct>(ctx, `select id, name->>'es' as name, stock_qty::float8 as stock_qty, stock_min::float8 as stock_min, sold_out
      from public.menu_products where business_id = $1 and track_stock and status <> 'archived' order by name->>'es'`, [b]),
    query<{ id: string; name: string; contact: string | null; notes: string | null; active: boolean }>(ctx,
      "select id, name, contact, notes, active from public.suppliers where business_id = $1 order by active desc, name", [b]),
    query<{ key: string; enabled: boolean }>(ctx, "select key, enabled from public.feature_flags where business_id = $1 and key in ('inventory_basic','inventory_advanced')", [b]),
  ]);
  return { items, products, suppliers, basic: !!flags.find((f) => f.key === "inventory_basic")?.enabled, advanced: !!flags.find((f) => f.key === "inventory_advanced")?.enabled };
}

export async function listMovements(ctx: DbContext, b: string, page: number) {
  const rows = await query<InvMovement & { total: number }>(ctx, `
    select m.id, m.created_at, m.kind, m.quantity::float8 as quantity, i.unit, coalesce(i.name, p.name->>'es') as target, m.reason, pr.full_name as actor,
      o.code as order_code, count(*) over()::int as total
    from public.inventory_movements m left join public.inventory_items i on i.id = m.item_id left join public.menu_products p on p.id = m.product_id
      left join public.profiles pr on pr.id = m.created_by left join public.orders o on o.id = m.order_id
    where m.business_id = $1 order by m.created_at desc limit 100 offset $2`, [b, (page - 1) * 100]);
  return { rows, total: rows[0]?.total ?? 0 };
}

export async function listRecipes(ctx: DbContext, b: string) {
  return query<Recipe>(ctx, `select p.id as product_id, p.name->>'es' as product, r.notes,
      coalesce((select jsonb_agg(jsonb_build_object('item_id', ri.item_id, 'quantity', ri.quantity::float8)) from public.recipe_ingredients ri where ri.recipe_id = r.id), '[]') as ingredients
    from public.menu_products p left join public.recipes r on r.product_id = p.id
    where p.business_id = $1 and p.status <> 'archived' order by (r.id is null), p.name->>'es'`, [b]);
}

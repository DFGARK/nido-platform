"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query, rpc, withDb } from "@/lib/db";
import { zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";

const zQty = z.number().min(-1_000_000).max(1_000_000);
const refresh = () => revalidatePath("/admin/inventory", "layout");

export const saveItem = staffAction("inventory.manage", z.object({
  id: zUuid.nullable(), name: z.string().trim().min(1).max(80), unit: z.enum(["g", "kg", "ml", "l", "unit", "oz", "lb"]),
  minQuantity: z.number().min(0).max(1_000_000), unitCostCents: z.number().int().min(0).max(99_999_999).nullable(), supplierId: zUuid.nullable(),
  allowNegative: z.boolean(), active: z.boolean(), initialQuantity: z.number().min(0).max(1_000_000).optional(),
}), async (i, ctx, s) => {
  const b = s.staff.business_id;
  if (i.id) {
    await query(ctx, `update public.inventory_items set name = $3, unit = $4, min_quantity = $5, unit_cost_cents = $6, supplier_id = $7, allow_negative = $8, active = $9
      where id = $1 and business_id = $2`, [i.id, b, i.name, i.unit, i.minQuantity, i.unitCostCents, i.supplierId, i.allowNegative, i.active]);
  } else {
    const [row] = await query<{ id: string }>(ctx, `insert into public.inventory_items(business_id, name, unit, min_quantity, unit_cost_cents, supplier_id, allow_negative, active)
      values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [b, i.name, i.unit, i.minQuantity, i.unitCostCents, i.supplierId, i.allowNegative, i.active]);
    if (i.initialQuantity) await rpc(ctx, "public.staff_inventory_movement", [row.id, null, "adjustment", i.initialQuantity, "Inventario inicial", i.unitCostCents]);
  }
  refresh(); return true;
});

export const recordMovement = staffAction("inventory.manage", z.object({
  itemId: zUuid.nullable(), productId: zUuid.nullable(), kind: z.enum(["purchase", "adjustment", "waste", "return", "correction"]),
  quantity: zQty.refine((q) => q !== 0, "invalid_quantity"), reason: z.string().trim().max(300), unitCostCents: z.number().int().min(0).max(99_999_999).nullable(),
}).refine((m) => (m.itemId === null) !== (m.productId === null), { message: "invalid_input" }), async (i, ctx) => {
  await rpc(ctx, "public.staff_inventory_movement", [i.itemId, i.productId, i.kind, i.quantity, i.reason || null, i.unitCostCents]);
  refresh(); return true;
});

export const saveSupplier = staffAction("inventory.manage", z.object({
  id: zUuid.nullable(), name: z.string().trim().min(1).max(120), contact: z.string().trim().max(200), notes: z.string().trim().max(500), active: z.boolean(),
}), async (i, ctx, s) => {
  if (i.id) await query(ctx, "update public.suppliers set name = $3, contact = nullif($4, ''), notes = nullif($5, ''), active = $6 where id = $1 and business_id = $2",
    [i.id, s.staff.business_id, i.name, i.contact, i.notes, i.active]);
  else await query(ctx, "insert into public.suppliers(business_id, name, contact, notes, active) values ($1, $2, nullif($3, ''), nullif($4, ''), $5)",
    [s.staff.business_id, i.name, i.contact, i.notes, i.active]);
  refresh(); return true;
});

export const saveRecipe = staffAction("inventory.manage", z.object({
  productId: zUuid, notes: z.string().trim().max(500), ingredients: z.array(z.object({ itemId: zUuid, quantity: z.number().positive().max(1_000_000) })).max(40),
}), async (i, ctx, s) => {
  await withDb(ctx, async (tx) => {
    const own = await tx.query("select 1 from public.menu_products where id = $1 and business_id = $2", [i.productId, s.staff.business_id]);
    if (!own.rows.length) throw Object.assign(new Error("not_found"), { code: "P0002" });
    if (i.ingredients.length === 0) { await tx.query("delete from public.recipes where product_id = $1", [i.productId]); return; }
    const r = await tx.query<{ id: string }>(`insert into public.recipes(product_id, notes) values ($1, nullif($2, ''))
      on conflict (product_id) do update set notes = excluded.notes, updated_at = now() returning id`, [i.productId, i.notes]);
    const rid = r.rows[0].id;
    await tx.query("delete from public.recipe_ingredients where recipe_id = $1", [rid]);
    for (const g of i.ingredients) await tx.query("insert into public.recipe_ingredients(recipe_id, item_id, quantity) values ($1, $2, $3)", [rid, g.itemId, g.quantity]);
  });
  refresh(); return true;
});

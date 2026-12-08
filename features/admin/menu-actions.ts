"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query, rpc, withDb } from "@/lib/db";
import { zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";
import { i18n, slugify } from "@/lib/text/slug";

const zText = (max: number) => z.string().trim().max(max);
const zName = z.string().trim().min(1).max(120);
const zSlug = z.string().trim().max(80).optional();

function refresh() {
  revalidatePath("/admin/menu", "layout");
  revalidatePath("/[locale]/menu", "page");
}

export const saveCategory = staffAction("menu.manage", z.object({
  id: zUuid.nullable(), nameEs: zName, nameEn: zText(120), descEs: zText(400), descEn: zText(400),
  slug: zSlug, sortOrder: z.number().int().min(0).max(9999), visible: z.boolean(),
}), async (i, ctx, s) => {
  const slug = slugify(i.slug || i.nameEs) || "categoria";
  const name = JSON.stringify(i18n(i.nameEs, i.nameEn)); const desc = JSON.stringify(i18n(i.descEs, i.descEn).es ? i18n(i.descEs, i.descEn) : {});
  if (i.id) {
    await query(ctx, `update public.menu_categories set name = $3, description = $4, slug = $5, sort_order = $6, visible = $7
      where id = $1 and business_id = $2`, [i.id, s.staff.business_id, name, desc, slug, i.sortOrder, i.visible]);
  } else {
    await query(ctx, `insert into public.menu_categories(business_id, name, description, slug, sort_order, visible) values ($1, $2, $3, $4, $5, $6)`,
      [s.staff.business_id, name, desc, slug, i.sortOrder, i.visible]);
  }
  refresh(); return true;
});

export const deleteCategory = staffAction("menu.manage", z.object({ id: zUuid }), async (i, ctx, s) => {
  await query(ctx, "delete from public.menu_categories where id = $1 and business_id = $2", [i.id, s.staff.business_id]);
  refresh(); return true;
});

const zWindow = z.object({ weekday: z.number().int().min(0).max(6), start: z.string().regex(/^\d{2}:\d{2}$/), end: z.string().regex(/^\d{2}:\d{2}$/) })
  .refine((w) => w.start < w.end, { message: "window_order" });

const zProduct = z.object({
  id: zUuid.nullable(),
  categoryId: zUuid, stationId: zUuid.nullable(),
  nameEs: zName, nameEn: zText(120), descEs: zText(600), descEn: zText(600), ingEs: zText(600), ingEn: zText(600),
  slug: zSlug, sku: zText(40),
  priceCents: z.number().int().min(0).max(99_999_999),
  status: z.enum(["active", "inactive", "archived"]), featured: z.boolean(), soldOut: z.boolean(),
  tags: z.array(z.string().trim().min(1).max(30)).max(12),
  sortOrder: z.number().int().min(0).max(9999),
  trackStock: z.boolean(), stockQty: z.number().min(0).max(1_000_000).nullable(), stockMin: z.number().min(0).max(1_000_000).nullable(),
  allergens: z.array(z.object({ id: zUuid, level: z.enum(["contains", "may_contain"]) })).max(30),
  groups: z.array(zUuid).max(20),
  windows: z.array(zWindow).max(28),
});

export const saveProduct = staffAction("menu.manage", zProduct, async (i, ctx, s) => {
  const biz = s.staff.business_id;
  const slug = slugify(i.slug || i.nameEs, 80) || "producto";
  const desc = (es: string, en: string) => JSON.stringify(es.trim() ? i18n(es, en) : {});
  const id = await withDb(ctx, async (tx) => {
    const vals = [biz, i.categoryId, i.stationId, slug, i.sku || null, JSON.stringify(i18n(i.nameEs, i.nameEn)), desc(i.descEs, i.descEn),
      desc(i.ingEs, i.ingEn), i.priceCents, i.status, i.featured, i.soldOut, i.tags, i.sortOrder, i.trackStock, i.stockQty, i.stockMin];
    let pid = i.id;
    if (pid) {
      const r = await tx.query(`update public.menu_products set category_id = $2, station_id = $3, slug = $4, sku = $5, name = $6, description = $7,
        ingredients = $8, price_cents = $9, status = $10, featured = $11, sold_out = $12, tags = $13, sort_order = $14,
        track_stock = $15, stock_qty = $16, stock_min = $17 where id = $18 and business_id = $1 returning id`, [...vals, pid]);
      if (!r.rows.length) throw Object.assign(new Error("not_found"), { code: "P0002", message: "not_found" });
    } else {
      const r = await tx.query<{ id: string }>(`insert into public.menu_products(business_id, category_id, station_id, slug, sku, name, description,
        ingredients, price_cents, status, featured, sold_out, tags, sort_order, track_stock, stock_qty, stock_min, created_by)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17, auth.uid()) returning id`, vals);
      pid = r.rows[0].id;
    }
    await tx.query("delete from public.product_allergens where product_id = $1", [pid]);
    for (const a of i.allergens) await tx.query("insert into public.product_allergens(product_id, allergen_id, level) values ($1, $2, $3)", [pid, a.id, a.level]);
    await tx.query("delete from public.product_modifier_groups where product_id = $1", [pid]);
    for (const [n, g] of i.groups.entries()) await tx.query("insert into public.product_modifier_groups(product_id, group_id, sort_order) values ($1, $2, $3)", [pid, g, n]);
    await tx.query("delete from public.product_availability where product_id = $1", [pid]);
    for (const w of i.windows) await tx.query("insert into public.product_availability(product_id, weekday, start_time, end_time) values ($1, $2, $3, $4)", [pid, w.weekday, w.start, w.end]);
    return pid;
  });
  refresh(); return { id };
});

export const setProductStatus = staffAction("menu.manage", z.object({ id: zUuid, status: z.enum(["active", "inactive", "archived"]) }), async (i, ctx, s) => {
  await query(ctx, "update public.menu_products set status = $3 where id = $1 and business_id = $2", [i.id, s.staff.business_id, i.status]);
  refresh(); return true;
});

export const setFeatured = staffAction("menu.manage", z.object({ id: zUuid, featured: z.boolean() }), async (i, ctx, s) => {
  await query(ctx, "update public.menu_products set featured = $3 where id = $1 and business_id = $2", [i.id, s.staff.business_id, i.featured]);
  refresh(); return true;
});

/** Kitchen/service can toggle availability with menu.availability (checked again in SQL). */
export const setSoldOut = staffAction(["menu.availability", "menu.manage"], z.object({ id: zUuid, soldOut: z.boolean() }), async (i, ctx) => {
  await rpc(ctx, "public.set_product_sold_out", [i.id, i.soldOut]);
  refresh(); return true;
});

export const saveModifierGroup = staffAction("menu.manage", z.object({
  id: zUuid.nullable(), kind: z.enum(["variant", "addon"]), nameEs: zName, nameEn: zText(120),
  min: z.number().int().min(0).max(20), max: z.number().int().min(1).max(20), active: z.boolean(),
}).refine((g) => g.min <= g.max, { message: "min_gt_max", path: ["min"] }), async (i, ctx, s) => {
  const name = JSON.stringify(i18n(i.nameEs, i.nameEn));
  if (i.id) await query(ctx, "update public.modifier_groups set kind = $3, name = $4, min_select = $5, max_select = $6, active = $7 where id = $1 and business_id = $2",
    [i.id, s.staff.business_id, i.kind, name, i.min, i.max, i.active]);
  else await query(ctx, "insert into public.modifier_groups(business_id, kind, name, min_select, max_select, active) values ($1, $2, $3, $4, $5, $6)",
    [s.staff.business_id, i.kind, name, i.min, i.max, i.active]);
  refresh(); return true;
});

export const saveModifier = staffAction("menu.manage", z.object({
  id: zUuid.nullable(), groupId: zUuid, nameEs: zName, nameEn: zText(120),
  priceDeltaCents: z.number().int().min(-10_000_000).max(10_000_000), isDefault: z.boolean(), soldOut: z.boolean(), active: z.boolean(),
}), async (i, ctx) => {
  const name = JSON.stringify(i18n(i.nameEs, i.nameEn));
  if (i.id) await query(ctx, "update public.modifiers set name = $3, price_delta_cents = $4, is_default = $5, sold_out = $6, active = $7 where id = $1 and group_id = $2",
    [i.id, i.groupId, name, i.priceDeltaCents, i.isDefault, i.soldOut, i.active]);
  else await query(ctx, `insert into public.modifiers(group_id, name, price_delta_cents, is_default, sold_out, active, sort_order)
    values ($1, $2, $3, $4, $5, $6, (select coalesce(max(sort_order), 0) + 1 from public.modifiers where group_id = $1))`,
    [i.groupId, name, i.priceDeltaCents, i.isDefault, i.soldOut, i.active]);
  refresh(); return true;
});

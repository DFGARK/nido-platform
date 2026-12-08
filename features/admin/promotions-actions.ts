"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query } from "@/lib/db";
import { zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";

const zIso = z.string().datetime({ offset: true }).nullable();

export const savePromotion = staffAction("promotions.manage", z.object({
  id: zUuid.nullable(), name: z.string().trim().min(2).max(120), kind: z.enum(["percent", "fixed"]), value: z.number().positive().max(1_000_000),
  appliesTo: z.enum(["order", "category", "product"]), categoryIds: z.array(zUuid).max(50), productIds: z.array(zUuid).max(200),
  startsAt: zIso, endsAt: zIso, maxUses: z.number().int().min(1).max(1_000_000).nullable(), stackable: z.boolean(), conditions: z.string().trim().max(600),
  status: z.enum(["draft", "active", "paused", "ended"]),
}).refine((p) => p.kind !== "percent" || p.value <= 100, { message: "percent_over_100", path: ["value"] })
  .refine((p) => !p.startsAt || !p.endsAt || p.startsAt < p.endsAt, { message: "end_before_start", path: ["endsAt"] }), async (i, ctx, s) => {
  const vals = [s.staff.business_id, i.name, i.kind, i.value, i.appliesTo, i.appliesTo === "category" ? i.categoryIds : [], i.appliesTo === "product" ? i.productIds : [],
    i.startsAt, i.endsAt, i.maxUses, i.stackable, i.conditions || null, i.status];
  if (i.id) await query(ctx, `update public.promotions set name = $2, kind = $3, value = $4, applies_to = $5, category_ids = $6, product_ids = $7, starts_at = $8, ends_at = $9,
      max_uses = $10, stackable = $11, conditions = $12, status = $13 where id = $14 and business_id = $1`, [...vals, i.id]);
  else await query(ctx, `insert into public.promotions(business_id, name, kind, value, applies_to, category_ids, product_ids, starts_at, ends_at, max_uses, stackable, conditions, status)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`, vals);
  revalidatePath("/admin/promotions"); return true;
});

export const saveCoupon = staffAction("promotions.manage", z.object({
  id: zUuid.nullable(), promotionId: zUuid, code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{4,30}$/, "invalid_code"),
  maxRedemptions: z.number().int().min(1).max(1_000_000).nullable(), perCustomer: z.number().int().min(1).max(100).nullable(),
  validFrom: zIso, validUntil: zIso, active: z.boolean(),
}), async (i, ctx, s) => {
  const vals = [s.staff.business_id, i.promotionId, i.code, i.maxRedemptions, i.perCustomer, i.validFrom, i.validUntil, i.active];
  if (i.id) await query(ctx, `update public.coupons set promotion_id = $2, code = $3, max_redemptions = $4, per_customer_limit = $5, valid_from = $6, valid_until = $7, active = $8
      where id = $9 and business_id = $1`, [...vals, i.id]);
  else await query(ctx, `insert into public.coupons(business_id, promotion_id, code, max_redemptions, per_customer_limit, valid_from, valid_until, active)
      values ($1,$2,$3,$4,$5,$6,$7,$8)`, vals);
  revalidatePath("/admin/promotions"); return true;
});

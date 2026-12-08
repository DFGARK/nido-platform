import "server-only";
import { query, type DbContext } from "@/lib/db";

export interface PromoRow {
  id: string; name: string; kind: "percent" | "fixed"; value: number; applies_to: "order" | "category" | "product"; category_ids: string[]; product_ids: string[];
  starts_at: string | null; ends_at: string | null; max_uses: number | null; uses: number; stackable: boolean; conditions: string | null; status: string; is_demo: boolean;
  coupons: { id: string; code: string; max_redemptions: number | null; per_customer_limit: number | null; valid_from: string | null; valid_until: string | null; active: boolean; redemptions: number }[];
}

export async function listPromotions(ctx: DbContext, b: string) {
  const [promos, categories, products] = await Promise.all([
    query<PromoRow>(ctx, `select p.id, p.name, p.kind, p.value::float8 as value, p.applies_to, p.category_ids, p.product_ids, p.starts_at, p.ends_at, p.max_uses, p.uses,
        p.stackable, p.conditions, p.status, p.is_demo,
        coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'max_redemptions', c.max_redemptions, 'per_customer_limit', c.per_customer_limit,
          'valid_from', c.valid_from, 'valid_until', c.valid_until, 'active', c.active,
          'redemptions', (select count(*) from public.coupon_redemptions r where r.coupon_id = c.id)) order by c.code)
          from public.coupons c where c.promotion_id = p.id), '[]') as coupons
      from public.promotions p where p.business_id = $1 order by p.status = 'ended', p.created_at desc`, [b]),
    query<{ id: string; name: string }>(ctx, "select id, name->>'es' as name from public.menu_categories where business_id = $1 order by sort_order", [b]),
    query<{ id: string; name: string }>(ctx, "select id, name->>'es' as name from public.menu_products where business_id = $1 and status = 'active' order by name->>'es'", [b]),
  ]);
  return { promos, categories, products };
}

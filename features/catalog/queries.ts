import "server-only";
import { cache } from "react";
import { anon, query, type DbContext } from "@/lib/db";
import { getBusiness } from "@/features/site/queries";
import type { I18nText } from "@/lib/i18n/text";

export interface Modifier { id: string; name: I18nText; price_delta_cents: number; is_default: boolean; sold_out: boolean }
export interface ModifierGroup { id: string; kind: "variant" | "addon"; name: I18nText; min_select: number; max_select: number; modifiers: Modifier[] }
export interface Product {
  id: string; slug: string; category_id: string; name: I18nText; description: I18nText; ingredients: I18nText;
  price_cents: number; featured: boolean; tags: string[]; sold_out: boolean; orderable: boolean; image_url: string | null;
  is_demo: boolean; groups: ModifierGroup[]; allergens: { key: string; name: I18nText; level: "contains" | "may_contain" }[];
}
export interface Category { id: string; slug: string; name: I18nText; description: I18nText; products: Product[] }

/** Public catalog (anon RLS: active products, visible categories). */
export const getCatalog = cache(async (ctx: DbContext = anon): Promise<Category[]> => {
  const b = await getBusiness();
  const rows = await query<{ data: Category[] }>(ctx, `
    select coalesce(jsonb_agg(c order by c.sort_order), '[]'::jsonb) as data from (
      select mc.id, mc.slug, mc.name, mc.description, mc.sort_order,
        coalesce((select jsonb_agg(p order by p.sort_order) from (
          select mp.id, mp.slug, mp.category_id, mp.name, mp.description, mp.ingredients, mp.price_cents, mp.featured, mp.tags,
            mp.sold_out, mp.sort_order, mp.is_demo, app.product_orderable(mp.id) as orderable,
            (select m.url from public.media_assets m where m.id = mp.image_id) as image_url,
            coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'kind', g.kind, 'name', g.name, 'min_select', g.min_select, 'max_select', g.max_select,
              'modifiers', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'price_delta_cents', m.price_delta_cents,
                 'is_default', m.is_default, 'sold_out', m.sold_out) order by m.sort_order), '[]'::jsonb) from public.modifiers m where m.group_id = g.id and m.active))
              order by pmg.sort_order) from public.product_modifier_groups pmg join public.modifier_groups g on g.id = pmg.group_id
              where pmg.product_id = mp.id and g.active), '[]'::jsonb) as groups,
            coalesce((select jsonb_agg(jsonb_build_object('key', a.key, 'name', a.name, 'level', pa.level)) from public.product_allergens pa
              join public.allergens a on a.id = pa.allergen_id where pa.product_id = mp.id), '[]'::jsonb) as allergens
          from public.menu_products mp where mp.category_id = mc.id and mp.status = 'active') p), '[]'::jsonb) as products
      from public.menu_categories mc where mc.business_id = $1 and mc.visible) c`, [b.id]);
  return rows[0]?.data ?? [];
});

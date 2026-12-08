import "server-only";
import { query, type DbContext } from "@/lib/db";

export type AdminCategory = { id: string; slug: string; name_es: string; name_en: string; desc_es: string; desc_en: string; sort_order: number; visible: boolean; products: number };
export type AdminProductRow = {
  id: string; category_id: string; name_es: string; name_en: string | null; price_cents: number; status: string; sold_out: boolean;
  featured: boolean; track_stock: boolean; stock_qty: number | null; station: string | null; groups: number; allergens: number; windows: number;
};

export async function listMenu(ctx: DbContext, biz: string, q?: string) {
  const [categories, products] = await Promise.all([
    query<AdminCategory>(ctx, `select c.id, c.slug, c.name->>'es' as name_es, coalesce(c.name->>'en', '') as name_en,
        coalesce(c.description->>'es', '') as desc_es, coalesce(c.description->>'en', '') as desc_en, c.sort_order, c.visible,
        (select count(*)::int from public.menu_products p where p.category_id = c.id and p.status <> 'archived') as products
      from public.menu_categories c where c.business_id = $1 order by c.sort_order, c.name->>'es'`, [biz]),
    query<AdminProductRow>(ctx, `select p.id, p.category_id, p.name->>'es' as name_es, p.name->>'en' as name_en, p.price_cents, p.status, p.sold_out,
        p.featured, p.track_stock, p.stock_qty::float8 as stock_qty, st.name->>'es' as station,
        (select count(*)::int from public.product_modifier_groups g where g.product_id = p.id) as groups,
        (select count(*)::int from public.product_allergens a where a.product_id = p.id) as allergens,
        (select count(*)::int from public.product_availability w where w.product_id = p.id) as windows
      from public.menu_products p left join public.preparation_stations st on st.id = p.station_id
      where p.business_id = $1 and ($2::text is null or p.name->>'es' ilike '%' || $2 || '%' or p.name->>'en' ilike '%' || $2 || '%' or p.sku ilike $2)
      order by p.status = 'archived', p.sort_order, p.name->>'es'`, [biz, q?.trim() || null]),
  ]);
  return { categories, products };
}

export type ProductEditorData = Awaited<ReturnType<typeof getProductEditor>>;

export async function getProductEditor(ctx: DbContext, biz: string, id: string | null) {
  const [product, categories, stations, allergens, groups] = await Promise.all([
    id ? query<{
      id: string; category_id: string; station_id: string | null; slug: string; sku: string | null; name: Record<string, string>;
      description: Record<string, string>; ingredients: Record<string, string>; price_cents: number; status: "active" | "inactive" | "archived";
      featured: boolean; sold_out: boolean; tags: string[]; sort_order: number; track_stock: boolean; stock_qty: number | null; stock_min: number | null;
      is_demo: boolean; updated_at: string;
      allergens: { id: string; level: "contains" | "may_contain" }[]; groups: string[]; windows: { weekday: number; start: string; end: string }[];
    }>(ctx, `select p.id, p.category_id, p.station_id, p.slug, p.sku, p.name, p.description, p.ingredients, p.price_cents, p.status, p.featured,
        p.sold_out, p.tags, p.sort_order, p.track_stock, p.stock_qty::float8 as stock_qty, p.stock_min::float8 as stock_min, p.is_demo, p.updated_at,
        coalesce((select jsonb_agg(jsonb_build_object('id', a.allergen_id, 'level', a.level)) from public.product_allergens a where a.product_id = p.id), '[]') as allergens,
        coalesce((select jsonb_agg(g.group_id order by g.sort_order) from public.product_modifier_groups g where g.product_id = p.id), '[]') as groups,
        coalesce((select jsonb_agg(jsonb_build_object('weekday', w.weekday, 'start', to_char(w.start_time, 'HH24:MI'), 'end', to_char(w.end_time, 'HH24:MI'))
          order by w.weekday, w.start_time) from public.product_availability w where w.product_id = p.id), '[]') as windows
      from public.menu_products p where p.id = $1 and p.business_id = $2`, [id, biz]).then((r) => r[0] ?? null) : Promise.resolve(null),
    query<{ id: string; name: string }>(ctx, "select id, name->>'es' as name from public.menu_categories where business_id = $1 order by sort_order", [biz]),
    query<{ id: string; name: string }>(ctx, "select id, name->>'es' as name from public.preparation_stations where business_id = $1 and active order by sort_order", [biz]),
    query<{ id: string; name: string }>(ctx, "select id, name->>'es' as name from public.allergens where business_id = $1 order by name->>'es'", [biz]),
    query<{ id: string; name: string; kind: string; options: string }>(ctx, `select g.id, g.name->>'es' as name, g.kind,
        coalesce((select string_agg(m.name->>'es', ', ' order by m.sort_order) from public.modifiers m where m.group_id = g.id and m.active), '') as options
      from public.modifier_groups g where g.business_id = $1 and g.active order by g.sort_order, g.name->>'es'`, [biz]),
  ]);
  return { product, categories, stations, allergens, groups };
}

export type AdminModifierGroup = {
  id: string; kind: "variant" | "addon"; name_es: string; name_en: string; min_select: number; max_select: number; active: boolean; products: number;
  modifiers: { id: string; name_es: string; name_en: string; price_delta_cents: number; is_default: boolean; sold_out: boolean; active: boolean }[];
};

export async function listModifierGroups(ctx: DbContext, biz: string) {
  return query<AdminModifierGroup>(ctx, `select g.id, g.kind, g.name->>'es' as name_es, coalesce(g.name->>'en', '') as name_en, g.min_select, g.max_select, g.active,
      (select count(*)::int from public.product_modifier_groups pg where pg.group_id = g.id) as products,
      coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name_es', m.name->>'es', 'name_en', coalesce(m.name->>'en', ''),
        'price_delta_cents', m.price_delta_cents, 'is_default', m.is_default, 'sold_out', m.sold_out, 'active', m.active) order by m.sort_order)
        from public.modifiers m where m.group_id = g.id), '[]') as modifiers
    from public.modifier_groups g where g.business_id = $1 order by g.active desc, g.sort_order, g.name->>'es'`, [biz]);
}

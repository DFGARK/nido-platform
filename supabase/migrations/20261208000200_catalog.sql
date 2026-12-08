-- ============================================================================
-- NIDO — 0002 Catalog: preparation stations, categories, products,
-- modifier groups (variants & add-ons), allergens, availability windows, media.
--
-- Translatable text is stored as jsonb {"es": "...", "en": "..."}; "es" is
-- required (default locale). Missing "en" falls back to "es" in the app and is
-- flagged in the admin.
-- ============================================================================

create or replace function app.valid_i18n(p jsonb, p_required boolean default true) returns boolean
language sql immutable as $$
  select jsonb_typeof(p) = 'object'
    and (not p_required or coalesce(length(trim(p ->> 'es')), 0) > 0)
    and (select bool_and(k in ('es','en')) from jsonb_object_keys(p) k) is not false
$$;

-- Media library (public photos go to a public bucket; private docs elsewhere).
create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  bucket text not null default 'public-media' check (bucket in ('public-media','private-docs')),
  path text not null,
  url text,
  alt jsonb not null default '{}'::jsonb check (app.valid_i18n(alt, false)),
  width int, height int,
  mime_type text check (mime_type in ('image/jpeg','image/png','image/webp','image/avif','image/svg+xml','application/pdf')),
  size_bytes int check (size_bytes between 0 and 15000000),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

create table public.preparation_stations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  key text not null check (key ~ '^[a-z_]{2,30}$'),
  name jsonb not null check (app.valid_i18n(name)),
  sort_order int not null default 0,
  active boolean not null default true,
  unique (business_id, key)
);

create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  slug text not null check (slug ~ '^[a-z0-9-]{2,60}$'),
  name jsonb not null check (app.valid_i18n(name)),
  description jsonb not null default '{}'::jsonb check (app.valid_i18n(description, false)),
  sort_order int not null default 0,
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, slug)
);

create table public.menu_products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  category_id uuid not null references public.menu_categories(id) on delete restrict,
  station_id uuid references public.preparation_stations(id) on delete set null,
  slug text not null check (slug ~ '^[a-z0-9-]{2,80}$'),
  sku text,
  name jsonb not null check (app.valid_i18n(name)),
  description jsonb not null default '{}'::jsonb check (app.valid_i18n(description, false)),
  ingredients jsonb not null default '{}'::jsonb check (app.valid_i18n(ingredients, false)),
  price_cents bigint not null check (price_cents >= 0 and price_cents < 100000000),
  tax_rate_bps int not null default 0 check (tax_rate_bps between 0 and 10000), -- informational; prices are tax-inclusive by default
  image_id uuid references public.media_assets(id) on delete set null,
  tags text[] not null default '{}',
  featured boolean not null default false,
  sort_order int not null default 0,
  status text not null default 'active' check (status in ('active','inactive','archived')),
  sold_out boolean not null default false,
  sold_out_at timestamptz,
  track_stock boolean not null default false,
  stock_qty numeric(12,3),
  stock_min numeric(12,3),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  unique (business_id, slug)
);
create index menu_products_category on public.menu_products(category_id, sort_order);

-- Modifier groups model BOTH variants (required single choice: size, milk) and
-- add-ons (optional multi choice: extra shot, syrup).
create table public.modifier_groups (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  kind text not null check (kind in ('variant','addon')),
  name jsonb not null check (app.valid_i18n(name)),
  min_select int not null default 0 check (min_select >= 0),
  max_select int not null default 1 check (max_select >= 1),
  sort_order int not null default 0,
  active boolean not null default true,
  check (min_select <= max_select)
);

create table public.modifiers (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.modifier_groups(id) on delete restrict,
  name jsonb not null check (app.valid_i18n(name)),
  price_delta_cents bigint not null default 0 check (price_delta_cents between -10000000 and 10000000),
  is_default boolean not null default false,
  sold_out boolean not null default false,
  sort_order int not null default 0,
  active boolean not null default true
);
create index modifiers_group on public.modifiers(group_id, sort_order);

create table public.product_modifier_groups (
  product_id uuid not null references public.menu_products(id) on delete cascade,
  group_id uuid not null references public.modifier_groups(id) on delete restrict,
  sort_order int not null default 0,
  primary key (product_id, group_id)
);

create table public.allergens (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  key text not null check (key ~ '^[a-z_]{2,30}$'),
  name jsonb not null check (app.valid_i18n(name)),
  unique (business_id, key)
);

create table public.product_allergens (
  product_id uuid not null references public.menu_products(id) on delete cascade,
  allergen_id uuid not null references public.allergens(id) on delete restrict,
  level text not null default 'contains' check (level in ('contains','may_contain')),
  primary key (product_id, allergen_id)
);

-- Optional schedule windows: when present, product is orderable only inside one.
create table public.product_availability (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.menu_products(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6), -- 0 = Sunday
  start_time time not null,
  end_time time not null,
  check (start_time < end_time)
);

create trigger t_categories_touch before update on public.menu_categories for each row execute function app.touch_updated_at();
create trigger t_products_touch before update on public.menu_products for each row execute function app.touch_updated_at();

-- Price change audit (financial-relevant)
create or replace function app.audit_product_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.price_cents is distinct from old.price_cents then
    perform app.audit(new.business_id, 'product.price_changed', 'menu_product', new.id::text,
      jsonb_build_object('from', old.price_cents, 'to', new.price_cents), null);
  end if;
  if new.sold_out is distinct from old.sold_out then
    new.sold_out_at := case when new.sold_out then now() else null end;
    perform app.audit(new.business_id, case when new.sold_out then 'product.sold_out' else 'product.restocked' end,
      'menu_product', new.id::text, null, null);
    if new.sold_out then
      perform app.notify(new.business_id, 'product_sold_out', 'Producto agotado', new.name ->> 'es',
        '/admin/menu', 'admin', 'menu_product', new.id::text);
    end if;
  end if;
  perform app.signal(new.business_id, 'menu', new.id::text);
  return new;
end $$;
create trigger t_products_audit before update on public.menu_products for each row execute function app.audit_product_change();

-- Is a product orderable right now (status, sold out, schedule windows)?
create or replace function app.product_orderable(p_product uuid, p_at timestamptz default now()) returns boolean
language sql stable security definer set search_path = '' as $$
  select p.status = 'active' and not p.sold_out
    and (p.track_stock = false or coalesce(p.stock_qty, 0) > 0)
    and c.visible
    and (not exists (select 1 from public.product_availability a where a.product_id = p.id)
      or exists (select 1 from public.product_availability a
        join public.businesses b on b.id = p.business_id
        where a.product_id = p.id
          and a.weekday = extract(dow from (p_at at time zone b.timezone))::int
          and (p_at at time zone b.timezone)::time between a.start_time and a.end_time))
  from public.menu_products p join public.menu_categories c on c.id = p.category_id
  where p.id = p_product
$$;
grant execute on function app.product_orderable(uuid, timestamptz) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.media_assets enable row level security;
alter table public.preparation_stations enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_products enable row level security;
alter table public.modifier_groups enable row level security;
alter table public.modifiers enable row level security;
alter table public.product_modifier_groups enable row level security;
alter table public.allergens enable row level security;
alter table public.product_allergens enable row level security;
alter table public.product_availability enable row level security;

-- Public can read the published catalog only.
create policy media_public_read on public.media_assets for select to anon, authenticated
  using (bucket = 'public-media' or app.is_staff(business_id));
create policy stations_read on public.preparation_stations for select to anon, authenticated using (true);
create policy categories_read on public.menu_categories for select to anon, authenticated
  using (visible or app.is_staff(business_id));
create policy products_read on public.menu_products for select to anon, authenticated
  using (status = 'active' or app.is_staff(business_id));
create policy mgroups_read on public.modifier_groups for select to anon, authenticated using (true);
create policy modifiers_read on public.modifiers for select to anon, authenticated using (true);
create policy pmg_read on public.product_modifier_groups for select to anon, authenticated using (true);
create policy allergens_read on public.allergens for select to anon, authenticated using (true);
create policy pallergens_read on public.product_allergens for select to anon, authenticated using (true);
create policy pavail_read on public.product_availability for select to anon, authenticated using (true);
grant select on public.media_assets, public.preparation_stations, public.menu_categories, public.menu_products,
  public.modifier_groups, public.modifiers, public.product_modifier_groups, public.allergens,
  public.product_allergens, public.product_availability to anon, authenticated;

-- Staff with menu.manage edit the catalog. Kitchen may toggle availability via
-- app.set_product_sold_out (menu.availability) without full edit rights.
create policy media_manage on public.media_assets for all to authenticated
  using (app.has_perm(business_id, 'content.manage') or app.has_perm(business_id, 'menu.manage'))
  with check (app.has_perm(business_id, 'content.manage') or app.has_perm(business_id, 'menu.manage'));
create policy stations_manage on public.preparation_stations for all to authenticated
  using (app.has_perm(business_id, 'settings.manage')) with check (app.has_perm(business_id, 'settings.manage'));
create policy categories_manage on public.menu_categories for all to authenticated
  using (app.has_perm(business_id, 'menu.manage')) with check (app.has_perm(business_id, 'menu.manage'));
create policy products_manage on public.menu_products for all to authenticated
  using (app.has_perm(business_id, 'menu.manage')) with check (app.has_perm(business_id, 'menu.manage'));
create policy mgroups_manage on public.modifier_groups for all to authenticated
  using (app.has_perm(business_id, 'menu.manage')) with check (app.has_perm(business_id, 'menu.manage'));
create policy modifiers_manage on public.modifiers for all to authenticated
  using (exists (select 1 from public.modifier_groups g where g.id = group_id and app.has_perm(g.business_id, 'menu.manage')))
  with check (exists (select 1 from public.modifier_groups g where g.id = group_id and app.has_perm(g.business_id, 'menu.manage')));
create policy pmg_manage on public.product_modifier_groups for all to authenticated
  using (exists (select 1 from public.menu_products p where p.id = product_id and app.has_perm(p.business_id, 'menu.manage')))
  with check (exists (select 1 from public.menu_products p where p.id = product_id and app.has_perm(p.business_id, 'menu.manage')));
create policy allergens_manage on public.allergens for all to authenticated
  using (app.has_perm(business_id, 'menu.manage')) with check (app.has_perm(business_id, 'menu.manage'));
create policy pallergens_manage on public.product_allergens for all to authenticated
  using (exists (select 1 from public.menu_products p where p.id = product_id and app.has_perm(p.business_id, 'menu.manage')))
  with check (exists (select 1 from public.menu_products p where p.id = product_id and app.has_perm(p.business_id, 'menu.manage')));
create policy pavail_manage on public.product_availability for all to authenticated
  using (exists (select 1 from public.menu_products p where p.id = product_id and app.has_perm(p.business_id, 'menu.manage')))
  with check (exists (select 1 from public.menu_products p where p.id = product_id and app.has_perm(p.business_id, 'menu.manage')));
grant insert, update, delete on public.media_assets, public.preparation_stations, public.menu_categories, public.menu_products,
  public.modifier_groups, public.modifiers, public.product_modifier_groups, public.allergens,
  public.product_allergens, public.product_availability to authenticated;

-- Narrow availability toggle for kitchen / service staff.
create or replace function public.set_product_sold_out(p_product uuid, p_sold_out boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  select business_id into b from public.menu_products where id = p_product;
  if b is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not (app.has_perm(b, 'menu.availability') or app.has_perm(b, 'menu.manage')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.menu_products set sold_out = p_sold_out where id = p_product;
end $$;
revoke all on function public.set_product_sold_out(uuid, boolean) from public;
grant execute on function public.set_product_sold_out(uuid, boolean) to authenticated;

-- ============================================================================
-- NIDO — 0007 Inventory: basic (product stock) and advanced (ingredients,
-- recipes, suppliers). Quantities only change through movements.
-- Deduction happens ONCE per order at a configurable stage
-- (settings.inventory.deduct_on = accepted | ready | delivered), and a later
-- cancellation creates compensating movements.
-- ============================================================================

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  name text not null, contact text, notes text,
  active boolean not null default true,
  is_demo boolean not null default false
);

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  name text not null check (length(name) between 1 and 80),
  unit text not null check (unit in ('g','kg','ml','l','unit','oz','lb')),
  quantity numeric(14,3) not null default 0,
  min_quantity numeric(14,3) not null default 0 check (min_quantity >= 0),
  unit_cost_cents bigint check (unit_cost_cents >= 0),
  supplier_id uuid references public.suppliers(id) on delete set null,
  allow_negative boolean not null default false,
  active boolean not null default true,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (business_id, name)
);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  item_id uuid references public.inventory_items(id) on delete restrict,
  product_id uuid references public.menu_products(id) on delete restrict, -- basic level (product stock)
  kind text not null check (kind in ('purchase','consumption','adjustment','waste','return','transfer','correction')),
  quantity numeric(14,3) not null check (quantity <> 0), -- signed
  unit_cost_cents bigint,
  order_id uuid references public.orders(id) on delete restrict,
  reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  check ((item_id is null) <> (product_id is null))
);
create index inventory_movements_item on public.inventory_movements(item_id, created_at desc);
create unique index inventory_one_consumption_per_order_item on public.inventory_movements(order_id, item_id, kind)
  where order_id is not null and item_id is not null;
create unique index inventory_one_consumption_per_order_product on public.inventory_movements(order_id, product_id, kind)
  where order_id is not null and product_id is not null;
create trigger inventory_movements_append_only before update or delete on public.inventory_movements
  for each row execute function app.forbid_mutation();

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null unique references public.menu_products(id) on delete cascade,
  notes text,
  updated_at timestamptz not null default now()
);
create table public.recipe_ingredients (
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  item_id uuid not null references public.inventory_items(id) on delete restrict,
  quantity numeric(14,3) not null check (quantity > 0),
  primary key (recipe_id, item_id)
);

alter table public.orders add column inventory_deducted_at timestamptz;
alter table public.orders add column inventory_returned_at timestamptz;

-- Apply a movement and update the cached quantity atomically.
create or replace function app.apply_inventory_movement(p_business uuid, p_item uuid, p_product uuid, p_kind text, p_qty numeric,
  p_order uuid, p_reason text, p_cost bigint default null) returns void
language plpgsql security definer set search_path = '' as $$
declare it public.inventory_items; pr public.menu_products;
begin
  if p_item is not null then
    select * into it from public.inventory_items where id = p_item and business_id = p_business for update;
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
    if it.quantity + p_qty < 0 and not it.allow_negative and p_kind not in ('consumption') then
      raise exception 'insufficient_stock' using errcode = 'P0001', detail = it.name;
    end if;
    insert into public.inventory_movements(business_id, item_id, kind, quantity, unit_cost_cents, order_id, reason, created_by)
      values (p_business, p_item, p_kind, p_qty, p_cost, p_order, p_reason, auth.uid());
    update public.inventory_items set quantity = quantity + p_qty, updated_at = now(),
      unit_cost_cents = coalesce(p_cost, unit_cost_cents) where id = p_item;
    if it.quantity + p_qty <= it.min_quantity and it.quantity > it.min_quantity then
      perform app.notify(p_business, 'stock_low', 'Stock bajo', it.name, '/admin/inventory', 'admin', 'inventory_item', p_item::text);
    end if;
  else
    select * into pr from public.menu_products where id = p_product and business_id = p_business for update;
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
    insert into public.inventory_movements(business_id, product_id, kind, quantity, order_id, reason, created_by)
      values (p_business, p_product, p_kind, p_qty, p_order, p_reason, auth.uid());
    update public.menu_products set stock_qty = coalesce(stock_qty, 0) + p_qty,
      sold_out = case when coalesce(stock_qty, 0) + p_qty <= 0 then true else sold_out end where id = p_product;
  end if;
end $$;
revoke all on function app.apply_inventory_movement(uuid, uuid, uuid, text, numeric, uuid, text, bigint) from public;

create or replace function app.order_inventory_hook() returns trigger
language plpgsql security definer set search_path = '' as $$
declare stage text; advanced boolean; basic boolean; ln record; ing record; reached boolean;
begin
  if new.status is not distinct from old.status then return new; end if;
  select coalesce(value ->> 'deduct_on', 'accepted') into stage from public.business_settings where business_id = new.business_id and key = 'inventory';
  stage := coalesce(stage, 'accepted');
  advanced := app.flag_enabled(new.business_id, 'inventory_advanced');
  basic := app.flag_enabled(new.business_id, 'inventory_basic');
  if not advanced and not basic then return new; end if;
  reached := case stage
    when 'accepted' then new.status in ('accepted','in_preparation','ready','delivered','closed')
    when 'ready' then new.status in ('ready','delivered','closed')
    else new.status in ('delivered','closed') end;
  if reached and new.inventory_deducted_at is null then
    for ln in select product_id, sum(quantity) q from public.order_items where order_id = new.id and status <> 'cancelled' and product_id is not null group by product_id loop
      if basic and exists (select 1 from public.menu_products where id = ln.product_id and track_stock) then
        perform app.apply_inventory_movement(new.business_id, null, ln.product_id, 'consumption', -ln.q, new.id, 'order ' || new.code);
      end if;
      if advanced then
        for ing in select ri.item_id, ri.quantity from public.recipes r join public.recipe_ingredients ri on ri.recipe_id = r.id where r.product_id = ln.product_id loop
          perform app.apply_inventory_movement(new.business_id, ing.item_id, null, 'consumption', -(ing.quantity * ln.q), new.id, 'order ' || new.code);
        end loop;
      end if;
    end loop;
    new.inventory_deducted_at := now();
  elsif new.status = 'cancelled' and new.inventory_deducted_at is not null and new.inventory_returned_at is null then
    for ing in select item_id, product_id, -sum(quantity) q from public.inventory_movements where order_id = new.id and kind = 'consumption' group by item_id, product_id loop
      perform app.apply_inventory_movement(new.business_id, ing.item_id, ing.product_id, 'return', ing.q, new.id, 'cancel ' || new.code);
    end loop;
    new.inventory_returned_at := now();
  end if;
  return new;
end $$;
create trigger t_orders_inventory before update of status on public.orders for each row execute function app.order_inventory_hook();

create or replace function public.staff_inventory_movement(p_item uuid, p_product uuid, p_kind text, p_qty numeric, p_reason text, p_cost bigint default null)
returns void language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  select business_id into b from public.inventory_items where id = p_item;
  if b is null then select business_id into b from public.menu_products where id = p_product; end if;
  if b is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(b, 'inventory.manage');
  if p_kind not in ('purchase','adjustment','waste','return','transfer','correction') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  if p_qty = 0 then raise exception 'invalid_quantity' using errcode = '22023'; end if;
  if p_kind in ('adjustment','waste','correction') and coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  perform app.apply_inventory_movement(b, p_item, p_product,
    p_kind, case when p_kind = 'waste' then -abs(p_qty) when p_kind = 'purchase' then abs(p_qty) else p_qty end, null, p_reason, p_cost);
  perform app.audit(b, 'inventory.' || p_kind, case when p_item is not null then 'inventory_item' else 'menu_product' end,
    coalesce(p_item, p_product)::text, jsonb_build_object('quantity', p_qty), p_reason);
  perform app.signal(b, 'inventory', coalesce(p_item, p_product)::text);
end $$;
revoke execute on function public.staff_inventory_movement(uuid, uuid, text, numeric, text, bigint) from public, anon;
grant execute on function public.staff_inventory_movement(uuid, uuid, text, numeric, text, bigint) to authenticated;

alter table public.suppliers enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
create policy suppliers_staff on public.suppliers for all to authenticated
  using (app.has_perm(business_id, 'inventory.manage')) with check (app.has_perm(business_id, 'inventory.manage'));
create policy inv_items_read on public.inventory_items for select to authenticated using (app.has_perm(business_id, 'inventory.view') or app.has_perm(business_id, 'inventory.manage'));
create policy inv_items_manage on public.inventory_items for all to authenticated
  using (app.has_perm(business_id, 'inventory.manage')) with check (app.has_perm(business_id, 'inventory.manage'));
create policy inv_mov_read on public.inventory_movements for select to authenticated using (app.has_perm(business_id, 'inventory.view') or app.has_perm(business_id, 'inventory.manage'));
create policy recipes_staff on public.recipes for all to authenticated
  using (exists (select 1 from public.menu_products p where p.id = product_id and app.has_perm(p.business_id, 'inventory.manage')))
  with check (exists (select 1 from public.menu_products p where p.id = product_id and app.has_perm(p.business_id, 'inventory.manage')));
create policy recipe_ing_staff on public.recipe_ingredients for all to authenticated
  using (exists (select 1 from public.recipes r join public.menu_products p on p.id = r.product_id where r.id = recipe_id and app.has_perm(p.business_id, 'inventory.manage')))
  with check (exists (select 1 from public.recipes r join public.menu_products p on p.id = r.product_id where r.id = recipe_id and app.has_perm(p.business_id, 'inventory.manage')));
grant select, insert, update, delete on public.suppliers, public.recipes, public.recipe_ingredients to authenticated;
grant select, insert on public.inventory_items to authenticated;
grant update (name, unit, min_quantity, unit_cost_cents, supplier_id, allow_negative, active) on public.inventory_items to authenticated;
grant select on public.inventory_movements to authenticated;

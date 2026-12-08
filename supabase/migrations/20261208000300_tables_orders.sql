-- ============================================================================
-- NIDO — 0003 Tables, table sessions, guest sessions, orders, service requests.
--
-- Security model for QR ordering
--   * dining_tables.public_token is random and unguessable; it only identifies a
--     table. It never grants staff access nor access to past sessions.
--   * A guest must JOIN the table's currently open table_session (optionally
--     with a temporary code from staff). Joining returns a random guest token;
--     only its SHA-256 hash is stored.
--   * All guest writes go through SECURITY DEFINER functions that re-validate
--     the session, rate-limit, recompute prices and enforce idempotency.
-- ============================================================================

create table public.dining_areas (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  location_id uuid references public.locations(id) on delete restrict,
  name jsonb not null check (app.valid_i18n(name)),
  sort_order int not null default 0,
  active boolean not null default true
);

create table public.dining_tables (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  location_id uuid references public.locations(id) on delete restrict,
  area_id uuid references public.dining_areas(id) on delete set null,
  label text not null check (length(label) between 1 and 20),
  capacity int not null default 4 check (capacity between 1 and 50),
  public_token text not null unique check (length(public_token) >= 20),
  token_rotated_at timestamptz not null default now(),
  grid_x int not null default 0 check (grid_x between 0 and 40),
  grid_y int not null default 0 check (grid_y between 0 and 40),
  service_status text not null default 'available'
    check (service_status in ('available','needs_cleaning','out_of_service','reserved')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, label)
);
create trigger t_tables_touch before update on public.dining_tables for each row execute function app.touch_updated_at();

-- Random, URL-safe token from gen_random_uuid() (CSPRNG, built in; no extension needed).
-- p_bytes is approximate entropy: each uuid contributes 122 random bits.
create or replace function app.random_token(p_bytes int default 18) returns text
language sql volatile set search_path = '' as $$
  select left(string_agg(replace(gen_random_uuid()::text, '-', ''), ''), greatest(24, p_bytes * 2))
  from generate_series(1, greatest(1, ceil(p_bytes / 15.0)::int + 1))
$$;

alter table public.dining_tables alter column public_token set default app.random_token(18);

create table public.table_sessions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  table_id uuid not null references public.dining_tables(id) on delete restrict,
  status text not null default 'open' check (status in ('open','closed')),
  access_code text check (access_code ~ '^[0-9]{4}$'),
  require_first_approval boolean not null default false,
  first_order_approved boolean not null default false,
  guests int check (guests between 1 and 60),
  waiter_staff_id uuid references public.staff_members(id) on delete set null,
  opened_at timestamptz not null default now(),
  opened_by uuid references auth.users(id),
  closed_at timestamptz,
  closed_by uuid references auth.users(id),
  close_reason text
);
-- At most one open session per table.
create unique index table_sessions_one_open on public.table_sessions(table_id) where status = 'open';
create index table_sessions_business_status on public.table_sessions(business_id, status);

create table public.guest_sessions (
  id uuid primary key default gen_random_uuid(),
  table_session_id uuid not null references public.table_sessions(id) on delete restrict,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked boolean not null default false
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  location_id uuid references public.locations(id) on delete restrict,
  code text not null,
  table_session_id uuid references public.table_sessions(id) on delete restrict,
  table_id uuid references public.dining_tables(id) on delete restrict,
  guest_session_id uuid references public.guest_sessions(id) on delete restrict,
  source text not null check (source in ('qr','staff','pos')),
  status text not null default 'new' check (status in
    ('pending_acceptance','new','accepted','in_preparation','ready','delivered','cancelled','closed')),
  payment_status text not null default 'pending' check (payment_status in ('pending','partial','paid','refunded','void')),
  subtotal_cents bigint not null default 0 check (subtotal_cents >= 0),
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  tax_cents bigint not null default 0 check (tax_cents >= 0),
  total_cents bigint not null default 0 check (total_cents >= 0),
  paid_cents bigint not null default 0,
  notes text check (length(notes) <= 500),
  cancel_reason text,
  idempotency_key text unique,
  created_by uuid references auth.users(id),
  accepted_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  ready_at timestamptz,
  delivered_at timestamptz,
  closed_at timestamptz,
  updated_at timestamptz not null default now(),
  is_demo boolean not null default false,
  unique (business_id, code)
);
create index orders_business_status on public.orders(business_id, status, created_at desc);
create index orders_session on public.orders(table_session_id);
create index orders_business_created on public.orders(business_id, created_at desc);
create trigger t_orders_touch before update on public.orders for each row execute function app.touch_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  product_id uuid references public.menu_products(id) on delete set null,
  station_id uuid references public.preparation_stations(id) on delete set null,
  -- historical snapshot: never recomputed after creation
  name_snapshot jsonb not null,
  unit_price_cents bigint not null check (unit_price_cents >= 0),
  quantity int not null check (quantity between 1 and 50),
  line_total_cents bigint not null check (line_total_cents >= 0),
  notes text check (length(notes) <= 300),
  status text not null default 'pending' check (status in ('pending','preparing','ready','delivered','cancelled')),
  cancel_reason text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ready_at timestamptz,
  delivered_at timestamptz
);
create index order_items_order on public.order_items(order_id);
create index order_items_station_status on public.order_items(station_id, status);

create table public.order_item_modifiers (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete restrict,
  modifier_id uuid references public.modifiers(id) on delete set null,
  group_name_snapshot jsonb not null,
  name_snapshot jsonb not null,
  price_delta_cents bigint not null
);
create index order_item_modifiers_item on public.order_item_modifiers(order_item_id);

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete restrict,
  order_item_id uuid references public.order_items(id) on delete restrict,
  from_status text,
  to_status text not null,
  reason text,
  actor_user_id uuid,
  created_at timestamptz not null default now()
);
create index order_status_history_order on public.order_status_history(order_id, created_at);

create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  table_session_id uuid not null references public.table_sessions(id) on delete restrict,
  table_id uuid not null references public.dining_tables(id) on delete restrict,
  kind text not null check (kind in ('call_waiter','request_bill','assistance')),
  status text not null default 'pending' check (status in ('pending','resolved')),
  note text check (length(note) <= 200),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id)
);
create unique index service_requests_one_pending on public.service_requests(table_session_id, kind) where status = 'pending';
create index service_requests_business_status on public.service_requests(business_id, status);

-- ---------------------------------------------------------------------------
-- Order status derivation from item statuses
-- ---------------------------------------------------------------------------
create or replace function app.recompute_order_status(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o record; n_total int; n_cancel int; n_ready int; n_prep int; n_deliv int; new_status text;
begin
  select * into o from public.orders where id = p_order for update;
  if o.status in ('pending_acceptance','cancelled','closed') then return; end if;
  select count(*), count(*) filter (where status = 'cancelled'), count(*) filter (where status = 'ready'),
         count(*) filter (where status = 'preparing'), count(*) filter (where status = 'delivered')
    into n_total, n_cancel, n_ready, n_prep, n_deliv
    from public.order_items where order_id = p_order;
  if n_total = n_cancel then
    new_status := 'cancelled';
  elsif n_deliv = n_total - n_cancel then
    new_status := 'delivered';
  elsif n_ready + n_deliv = n_total - n_cancel then
    new_status := 'ready';
  elsif n_prep > 0 or n_ready > 0 or n_deliv > 0 then
    new_status := 'in_preparation';
  else
    new_status := case when o.status = 'new' then 'new' else 'accepted' end;
  end if;
  if new_status <> o.status then
    update public.orders set status = new_status,
      ready_at = case when new_status = 'ready' and ready_at is null then now() else ready_at end,
      delivered_at = case when new_status = 'delivered' then now() else delivered_at end,
      cancel_reason = case when new_status = 'cancelled' then coalesce(cancel_reason, 'all_items_cancelled') else cancel_reason end
    where id = p_order;
    insert into public.order_status_history(order_id, from_status, to_status, actor_user_id)
      values (p_order, o.status, new_status, auth.uid());
  end if;
  -- recompute totals excluding cancelled lines
  update public.orders set
    subtotal_cents = coalesce((select sum(line_total_cents) from public.order_items where order_id = p_order and status <> 'cancelled'), 0),
    total_cents = greatest(0, coalesce((select sum(line_total_cents) from public.order_items where order_id = p_order and status <> 'cancelled'), 0) - discount_cents)
  where id = p_order;
  perform app.signal(o.business_id, 'orders', p_order::text);
end $$;
revoke all on function app.recompute_order_status(uuid) from public;

-- ---------------------------------------------------------------------------
-- Guest-facing functions (anon)
-- ---------------------------------------------------------------------------
create or replace function app.hash_token(p text) returns text language sql immutable as $$
  select encode(sha256(convert_to(p, 'UTF8')), 'hex')
$$;

-- Public table info by QR token. Returns nothing sensitive.
create or replace function public.table_lookup(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t record; s record; mode text;
begin
  select dt.*, b.slug as business_slug into t from public.dining_tables dt
    join public.businesses b on b.id = dt.business_id
    where dt.public_token = p_token and dt.active;
  if not found then return null; end if;
  select * into s from public.table_sessions where table_id = t.id and status = 'open';
  select coalesce((value ->> 'qr_mode'), 'session') into mode from public.business_settings
    where business_id = t.business_id and key = 'ordering';
  return jsonb_build_object(
    'table_label', t.label,
    'business_slug', t.business_slug,
    'qr_ordering_enabled', app.flag_enabled(t.business_id, 'qr_ordering'),
    'session_open', s.id is not null,
    'code_required', s.id is not null and s.access_code is not null,
    'self_start', coalesce(mode, 'session') = 'self_start',
    'out_of_service', t.service_status = 'out_of_service');
end $$;

-- Join the open session of a table; returns a one-time-visible guest token.
create or replace function public.join_table_session(p_token text, p_code text default null, p_client_fingerprint text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t record; s record; mode text; raw text; gid uuid;
begin
  select * into t from public.dining_tables where public_token = p_token and active;
  if not found then raise exception 'table_not_found' using errcode = 'P0002'; end if;
  if not app.flag_enabled(t.business_id, 'qr_ordering') then raise exception 'qr_ordering_disabled' using errcode = 'P0001'; end if;
  if t.service_status = 'out_of_service' then raise exception 'table_out_of_service' using errcode = 'P0001'; end if;
  if not app.rate_limit('join:' || t.id::text || ':' || coalesce(p_client_fingerprint, ''), 10, interval '10 minutes') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  select * into s from public.table_sessions where table_id = t.id and status = 'open' for update;
  if not found then
    select coalesce(value ->> 'qr_mode', 'session') into mode from public.business_settings
      where business_id = t.business_id and key = 'ordering';
    if coalesce(mode, 'session') <> 'self_start' then
      raise exception 'session_not_open' using errcode = 'P0001';
    end if;
    -- self start: a session is created but the first order needs staff approval
    insert into public.table_sessions(business_id, table_id, require_first_approval)
      values (t.business_id, t.id, true) returning * into s;
    perform app.notify(t.business_id, 'table_self_started', 'Mesa ' || t.label, 'Clientes escanearon el QR sin sesión abierta. El primer pedido requiere aprobación.', '/service', 'waiter', 'table', t.id::text);
  elsif s.access_code is not null and (p_code is null or p_code <> s.access_code) then
    raise exception 'invalid_code' using errcode = 'P0001';
  end if;
  raw := app.random_token(32);
  insert into public.guest_sessions(table_session_id, token_hash) values (s.id, app.hash_token(raw)) returning id into gid;
  perform app.signal(t.business_id, 'tables', t.id::text);
  return jsonb_build_object('guest_token', raw, 'table_label', t.label, 'table_session_id', s.id);
end $$;

-- Resolve a guest token to its (still open) session; raises if invalid.
create or replace function app.guest_context(p_guest_token text) returns record
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select g.id as guest_id, s.id as session_id, s.business_id, s.table_id, s.require_first_approval,
         s.first_order_approved, t.label as table_label
    into r
    from public.guest_sessions g
    join public.table_sessions s on s.id = g.table_session_id
    join public.dining_tables t on t.id = s.table_id
    where g.token_hash = app.hash_token(p_guest_token) and not g.revoked and s.status = 'open';
  if not found then raise exception 'guest_session_invalid' using errcode = 'P0001'; end if;
  update public.guest_sessions set last_seen_at = now() where id = r.guest_id;
  return r;
end $$;
revoke all on function app.guest_context(text) from public;

-- Server-side pricing of a cart. Validates products, modifier rules & availability.
-- p_items: [{"product_id": uuid, "quantity": int, "modifier_ids": [uuid], "notes": text, "expected_unit_cents": int?}]
-- Returns {"lines":[...], "subtotal_cents": n, "issues":[...]} — issues non-empty => not orderable.
create or replace function public.price_cart(p_business uuid, p_items jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare it jsonb; p record; g record; m record; lines jsonb := '[]'::jsonb; issues jsonb := '[]'::jsonb;
  unit bigint; mods jsonb; mod_ids uuid[]; n_sel int; subtotal bigint := 0; q int; idx int := 0;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('lines', '[]'::jsonb, 'subtotal_cents', 0, 'issues', jsonb_build_array(jsonb_build_object('code','empty_cart')));
  end if;
  if jsonb_array_length(p_items) > 40 then
    return jsonb_build_object('lines', '[]'::jsonb, 'subtotal_cents', 0, 'issues', jsonb_build_array(jsonb_build_object('code','too_many_lines')));
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    q := coalesce((it ->> 'quantity')::int, 0);
    select * into p from public.menu_products where id = (it ->> 'product_id')::uuid and business_id = p_business;
    if not found then
      issues := issues || jsonb_build_object('index', idx, 'code', 'product_not_found');
      idx := idx + 1; continue;
    end if;
    if q < 1 or q > 20 then
      issues := issues || jsonb_build_object('index', idx, 'code', 'invalid_quantity', 'product_id', p.id);
    end if;
    if not app.product_orderable(p.id) then
      issues := issues || jsonb_build_object('index', idx, 'code', 'product_unavailable', 'product_id', p.id);
    end if;
    mod_ids := coalesce(array(select jsonb_array_elements_text(coalesce(it -> 'modifier_ids', '[]'::jsonb))::uuid), '{}');
    unit := p.price_cents; mods := '[]'::jsonb;
    -- every selected modifier must belong to a group attached to the product
    if exists (select 1 from unnest(mod_ids) x where not exists (
        select 1 from public.modifiers mm join public.product_modifier_groups pmg on pmg.group_id = mm.group_id
        where mm.id = x and pmg.product_id = p.id and mm.active)) then
      issues := issues || jsonb_build_object('index', idx, 'code', 'invalid_modifier', 'product_id', p.id);
    end if;
    for g in select mg.* from public.modifier_groups mg join public.product_modifier_groups pmg on pmg.group_id = mg.id
             where pmg.product_id = p.id and mg.active order by pmg.sort_order loop
      select count(*) into n_sel from public.modifiers mm where mm.group_id = g.id and mm.id = any(mod_ids);
      if n_sel < g.min_select or n_sel > g.max_select then
        issues := issues || jsonb_build_object('index', idx, 'code', 'modifier_selection', 'product_id', p.id, 'group_id', g.id);
      end if;
      for m in select mm.* from public.modifiers mm where mm.group_id = g.id and mm.id = any(mod_ids) order by mm.sort_order loop
        if m.sold_out then
          issues := issues || jsonb_build_object('index', idx, 'code', 'modifier_unavailable', 'product_id', p.id, 'modifier_id', m.id);
        end if;
        unit := unit + m.price_delta_cents;
        mods := mods || jsonb_build_object('modifier_id', m.id, 'group_name', g.name, 'name', m.name, 'price_delta_cents', m.price_delta_cents);
      end loop;
    end loop;
    unit := greatest(unit, 0);
    if it ? 'expected_unit_cents' and (it ->> 'expected_unit_cents')::bigint <> unit then
      issues := issues || jsonb_build_object('index', idx, 'code', 'price_changed', 'product_id', p.id, 'unit_cents', unit);
    end if;
    lines := lines || jsonb_build_object('product_id', p.id, 'name', p.name, 'station_id', p.station_id,
      'quantity', greatest(q, 0), 'unit_cents', unit, 'line_total_cents', unit * greatest(q, 0),
      'modifiers', mods, 'notes', left(nullif(trim(coalesce(it ->> 'notes', '')), ''), 300));
    subtotal := subtotal + unit * greatest(q, 0);
    idx := idx + 1;
  end loop;
  return jsonb_build_object('lines', lines, 'subtotal_cents', subtotal, 'issues', issues);
end $$;

-- Internal: insert an order from priced lines.
create or replace function app.insert_order(p_business uuid, p_session uuid, p_table uuid, p_guest uuid,
  p_source text, p_status text, p_priced jsonb, p_notes text, p_idem text, p_is_demo boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare oid uuid; ln jsonb; iid uuid; md jsonb; code text;
begin
  code := app.next_code(p_business, 'order', 'P-');
  insert into public.orders(business_id, code, table_session_id, table_id, guest_session_id, source, status,
    subtotal_cents, total_cents, notes, idempotency_key, created_by, is_demo)
  values (p_business, code, p_session, p_table, p_guest, p_source, p_status,
    (p_priced ->> 'subtotal_cents')::bigint, (p_priced ->> 'subtotal_cents')::bigint,
    left(nullif(trim(coalesce(p_notes, '')), ''), 500), p_idem, auth.uid(), p_is_demo)
  returning id into oid;
  for ln in select * from jsonb_array_elements(p_priced -> 'lines') loop
    insert into public.order_items(order_id, product_id, station_id, name_snapshot, unit_price_cents, quantity, line_total_cents, notes)
    values (oid, (ln ->> 'product_id')::uuid, nullif(ln ->> 'station_id', '')::uuid, ln -> 'name',
      (ln ->> 'unit_cents')::bigint, (ln ->> 'quantity')::int, (ln ->> 'line_total_cents')::bigint, ln ->> 'notes')
    returning id into iid;
    for md in select * from jsonb_array_elements(ln -> 'modifiers') loop
      insert into public.order_item_modifiers(order_item_id, modifier_id, group_name_snapshot, name_snapshot, price_delta_cents)
      values (iid, (md ->> 'modifier_id')::uuid, md -> 'group_name', md -> 'name', (md ->> 'price_delta_cents')::bigint);
    end loop;
  end loop;
  insert into public.order_status_history(order_id, to_status, actor_user_id) values (oid, p_status, auth.uid());
  return oid;
end $$;
revoke all on function app.insert_order(uuid, uuid, uuid, uuid, text, text, jsonb, text, text, boolean) from public;

-- Guest places an order (idempotent).
create or replace function public.guest_place_order(p_guest_token text, p_idempotency_key text, p_items jsonb, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare ctx record; prev jsonb; priced jsonb; status text; oid uuid; res jsonb; approval_mode boolean; max_per_10 int;
begin
  if p_idempotency_key is null or length(p_idempotency_key) < 16 or length(p_idempotency_key) > 100 then
    raise exception 'invalid_idempotency_key' using errcode = '22023';
  end if;
  ctx := app.guest_context(p_guest_token);
  -- serialize per session so double submits and concurrent guests are ordered
  perform pg_advisory_xact_lock(hashtext('order:' || ctx.session_id::text));
  select response into prev from public.idempotency_keys where key = p_idempotency_key;
  if found then return prev || jsonb_build_object('replayed', true); end if;
  if not app.flag_enabled(ctx.business_id, 'qr_ordering') then raise exception 'qr_ordering_disabled' using errcode = 'P0001'; end if;
  select coalesce((value ->> 'max_orders_per_10min')::int, 6) into max_per_10 from public.business_settings
    where business_id = ctx.business_id and key = 'ordering';
  if not app.rate_limit('order:' || ctx.session_id::text, coalesce(max_per_10, 6), interval '10 minutes') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  priced := public.price_cart(ctx.business_id, p_items);
  if jsonb_array_length(priced -> 'issues') > 0 then
    return jsonb_build_object('ok', false, 'issues', priced -> 'issues', 'lines', priced -> 'lines');
  end if;
  select coalesce((value ->> 'require_acceptance')::boolean, false) into approval_mode from public.business_settings
    where business_id = ctx.business_id and key = 'ordering';
  status := case when (ctx.require_first_approval and not ctx.first_order_approved) or coalesce(approval_mode, false)
    then 'pending_acceptance' else 'new' end;
  oid := app.insert_order(ctx.business_id, ctx.session_id, ctx.table_id, ctx.guest_id, 'qr', status, priced, p_notes,
    p_idempotency_key, (select is_demo from public.businesses where id = ctx.business_id));
  select jsonb_build_object('ok', true, 'order_id', id, 'code', code, 'status', status, 'total_cents', total_cents)
    into res from public.orders where id = oid;
  insert into public.idempotency_keys(key, scope, business_id, response) values (p_idempotency_key, 'order', ctx.business_id, res);
  perform app.notify(ctx.business_id, 'order_new', 'Pedido nuevo · Mesa ' || ctx.table_label, res ->> 'code',
    '/admin/orders', null, 'order', oid::text);
  perform app.signal(ctx.business_id, 'orders', oid::text);
  return res;
end $$;

-- Guest reads orders of THEIR current table session only.
create or replace function public.guest_session_orders(p_guest_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ctx record;
begin
  ctx := app.guest_context(p_guest_token);
  return jsonb_build_object(
    'table_label', ctx.table_label,
    'orders', coalesce((select jsonb_agg(jsonb_build_object(
      'id', o.id, 'code', o.code, 'status', o.status, 'payment_status', o.payment_status,
      'total_cents', o.total_cents, 'created_at', o.created_at,
      'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name_snapshot, 'quantity', i.quantity,
         'status', i.status, 'line_total_cents', i.line_total_cents,
         'modifiers', (select coalesce(jsonb_agg(m.name_snapshot), '[]'::jsonb) from public.order_item_modifiers m where m.order_item_id = i.id))
         order by i.created_at), '[]'::jsonb) from public.order_items i where i.order_id = o.id)
      ) order by o.created_at desc) from public.orders o where o.table_session_id = ctx.session_id), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(jsonb_build_object('kind', r.kind, 'status', r.status, 'created_at', r.created_at))
      from public.service_requests r where r.table_session_id = ctx.session_id and r.status = 'pending'), '[]'::jsonb));
end $$;

create or replace function public.guest_service_request(p_guest_token text, p_kind text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare ctx record; rid uuid;
begin
  if p_kind not in ('call_waiter','request_bill','assistance') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  ctx := app.guest_context(p_guest_token);
  if not app.rate_limit('svc:' || ctx.session_id::text, 8, interval '10 minutes') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  select id into rid from public.service_requests where table_session_id = ctx.session_id and kind = p_kind and status = 'pending';
  if found then return jsonb_build_object('ok', true, 'already_pending', true); end if;
  insert into public.service_requests(business_id, table_session_id, table_id, kind, note)
    values (ctx.business_id, ctx.session_id, ctx.table_id, p_kind, left(nullif(trim(coalesce(p_note, '')), ''), 200))
    returning id into rid;
  perform app.notify(ctx.business_id, case p_kind when 'request_bill' then 'bill_request' else 'waiter_call' end,
    'Mesa ' || ctx.table_label, case p_kind when 'request_bill' then 'Solicita la cuenta' when 'call_waiter' then 'Llama al mesero' else 'Solicita atención' end,
    '/service', 'waiter', 'service_request', rid::text);
  perform app.signal(ctx.business_id, 'service_requests', rid::text);
  return jsonb_build_object('ok', true, 'already_pending', false);
end $$;

revoke all on function public.table_lookup(text) from public;
revoke all on function public.join_table_session(text, text, text) from public;
revoke all on function public.price_cart(uuid, jsonb) from public;
revoke all on function public.guest_place_order(text, text, jsonb, text) from public;
revoke all on function public.guest_session_orders(text) from public;
revoke all on function public.guest_service_request(text, text, text) from public;
grant execute on function public.table_lookup(text), public.join_table_session(text, text, text),
  public.price_cart(uuid, jsonb), public.guest_place_order(text, text, jsonb, text),
  public.guest_session_orders(text), public.guest_service_request(text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Staff functions
-- ---------------------------------------------------------------------------
create or replace function public.staff_open_table(p_table uuid, p_guests int default null, p_with_code boolean default false,
  p_require_first_approval boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t record; s record; code text;
begin
  select * into t from public.dining_tables where id = p_table for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(t.business_id, 'tables.operate');
  if t.service_status = 'out_of_service' then raise exception 'table_out_of_service' using errcode = 'P0001'; end if;
  if exists (select 1 from public.table_sessions where table_id = p_table and status = 'open') then
    raise exception 'session_already_open' using errcode = 'P0001';
  end if;
  code := case when p_with_code then lpad((floor(random() * 10000))::int::text, 4, '0') end;
  insert into public.table_sessions(business_id, table_id, access_code, require_first_approval, guests, waiter_staff_id, opened_by)
  values (t.business_id, p_table, code, p_require_first_approval, p_guests, app.current_staff_id(t.business_id), auth.uid())
  returning * into s;
  update public.dining_tables set service_status = 'available' where id = p_table and service_status = 'reserved';
  perform app.audit(t.business_id, 'table.opened', 'table_session', s.id::text, jsonb_build_object('table', t.label), null);
  perform app.signal(t.business_id, 'tables', p_table::text);
  return jsonb_build_object('session_id', s.id, 'access_code', code);
end $$;

create or replace function public.staff_close_table(p_session uuid, p_reason text default null, p_force boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare s record; open_orders int; unpaid bigint;
begin
  select * into s from public.table_sessions where id = p_session for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(s.business_id, 'tables.operate');
  if s.status <> 'open' then raise exception 'session_not_open' using errcode = 'P0001'; end if;
  select count(*) filter (where status not in ('delivered','cancelled','closed')),
         coalesce(sum(total_cents - paid_cents) filter (where status <> 'cancelled' and payment_status not in ('paid','void','refunded')), 0)
    into open_orders, unpaid from public.orders where table_session_id = p_session;
  if (open_orders > 0 or unpaid > 0) and not p_force then
    raise exception 'session_has_pending' using errcode = 'P0001',
      detail = json_build_object('open_orders', open_orders, 'unpaid_cents', unpaid)::text;
  end if;
  if p_force then
    perform app.require_perm(s.business_id, 'orders.manage');
    if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  end if;
  update public.table_sessions set status = 'closed', closed_at = now(), closed_by = auth.uid(), close_reason = p_reason where id = p_session;
  update public.guest_sessions set revoked = true where table_session_id = p_session;
  update public.orders set status = 'closed', closed_at = now() where table_session_id = p_session and status in ('delivered');
  update public.service_requests set status = 'resolved', resolved_at = now(), resolved_by = auth.uid() where table_session_id = p_session and status = 'pending';
  update public.dining_tables set service_status = 'needs_cleaning' where id = s.table_id;
  perform app.audit(s.business_id, case when p_force then 'table.force_closed' else 'table.closed' end, 'table_session', p_session::text,
    jsonb_build_object('open_orders', open_orders, 'unpaid_cents', unpaid), p_reason);
  perform app.signal(s.business_id, 'tables', s.table_id::text);
end $$;

create or replace function public.staff_set_table_status(p_table uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare t record;
begin
  select * into t from public.dining_tables where id = p_table;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(t.business_id, 'tables.operate');
  if p_status not in ('available','needs_cleaning','out_of_service','reserved') then raise exception 'invalid_status' using errcode = '22023'; end if;
  update public.dining_tables set service_status = p_status where id = p_table;
  perform app.signal(t.business_id, 'tables', p_table::text);
end $$;

create or replace function public.staff_rotate_table_token(p_table uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t record; tok text;
begin
  select * into t from public.dining_tables where id = p_table;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(t.business_id, 'tables.manage');
  tok := app.random_token(18);
  update public.dining_tables set public_token = tok, token_rotated_at = now() where id = p_table;
  perform app.audit(t.business_id, 'table.token_rotated', 'dining_table', p_table::text, null, null);
  return tok;
end $$;

-- Staff creates an order for an open session (waiter / POS). Same pricing rules.
create or replace function public.staff_create_order(p_session uuid, p_idempotency_key text, p_items jsonb, p_notes text default null,
  p_source text default 'staff')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s record; prev jsonb; priced jsonb; oid uuid; res jsonb;
begin
  select * into s from public.table_sessions where id = p_session;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(s.business_id, 'orders.create');
  if s.status <> 'open' then raise exception 'session_not_open' using errcode = 'P0001'; end if;
  if p_source not in ('staff','pos') then raise exception 'invalid_source' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('order:' || p_session::text));
  select response into prev from public.idempotency_keys where key = p_idempotency_key;
  if found then return prev || jsonb_build_object('replayed', true); end if;
  priced := public.price_cart(s.business_id, p_items);
  if jsonb_array_length(priced -> 'issues') > 0 then
    return jsonb_build_object('ok', false, 'issues', priced -> 'issues', 'lines', priced -> 'lines');
  end if;
  oid := app.insert_order(s.business_id, s.id, s.table_id, null, p_source, 'accepted', priced, p_notes, p_idempotency_key,
    (select is_demo from public.businesses where id = s.business_id));
  update public.orders set accepted_at = now(), accepted_by = auth.uid() where id = oid;
  select jsonb_build_object('ok', true, 'order_id', id, 'code', code, 'status', status, 'total_cents', total_cents) into res from public.orders where id = oid;
  insert into public.idempotency_keys(key, scope, business_id, response) values (p_idempotency_key, 'order', s.business_id, res);
  perform app.audit(s.business_id, 'order.created', 'order', oid::text, jsonb_build_object('total_cents', res -> 'total_cents', 'source', p_source), null);
  perform app.signal(s.business_id, 'orders', oid::text);
  return res;
end $$;

-- Order-level actions with a server-validated state machine.
create or replace function public.staff_order_action(p_order uuid, p_action text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare o record; to_status text;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  case p_action
    when 'approve' then  -- pending_acceptance -> new
      perform app.require_perm(o.business_id, 'orders.manage');
      if o.status <> 'pending_acceptance' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
      to_status := 'new';
      update public.table_sessions set first_order_approved = true where id = o.table_session_id;
    when 'accept' then   -- new -> accepted (kitchen or orders.manage)
      if not (app.has_perm(o.business_id, 'kitchen.operate') or app.has_perm(o.business_id, 'orders.manage')) then
        raise exception 'forbidden' using errcode = '42501'; end if;
      if o.status <> 'new' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
      to_status := 'accepted';
    when 'reject', 'cancel' then
      perform app.require_perm(o.business_id, 'orders.manage');
      if o.status in ('cancelled','closed','delivered') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
      if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
      if o.paid_cents > 0 then raise exception 'order_has_payments' using errcode = 'P0001'; end if;
      to_status := 'cancelled';
      update public.order_items set status = 'cancelled', cancel_reason = p_reason where order_id = p_order and status <> 'cancelled';
    when 'deliver' then
      if not (app.has_perm(o.business_id, 'orders.serve') or app.has_perm(o.business_id, 'orders.manage')) then
        raise exception 'forbidden' using errcode = '42501'; end if;
      if o.status not in ('ready','in_preparation','accepted') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
      update public.order_items set status = 'delivered', delivered_at = now() where order_id = p_order and status in ('ready');
      perform app.recompute_order_status(p_order);
      perform app.audit(o.business_id, 'order.delivered', 'order', p_order::text, null, null);
      return;
    else raise exception 'invalid_action' using errcode = '22023';
  end case;
  update public.orders set status = to_status,
    accepted_at = case when to_status = 'accepted' then now() else accepted_at end,
    accepted_by = case when to_status = 'accepted' then auth.uid() else accepted_by end,
    cancel_reason = case when to_status = 'cancelled' then p_reason else cancel_reason end,
    payment_status = case when to_status = 'cancelled' then 'void' else payment_status end,
    total_cents = case when to_status = 'cancelled' then 0 else total_cents end
  where id = p_order;
  insert into public.order_status_history(order_id, from_status, to_status, reason, actor_user_id)
    values (p_order, o.status, to_status, p_reason, auth.uid());
  perform app.audit(o.business_id, 'order.' || p_action, 'order', p_order::text,
    jsonb_build_object('from', o.status, 'to', to_status), p_reason);
  perform app.signal(o.business_id, 'orders', p_order::text);
end $$;

-- Item-level status (kitchen display). pending -> preparing -> ready -> delivered; cancel needs reason.
create or replace function public.staff_item_status(p_item uuid, p_status text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare i record; o record; ok boolean;
begin
  select * into i from public.order_items where id = p_item for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  select * into o from public.orders where id = i.order_id for update;
  if o.status in ('pending_acceptance','cancelled','closed') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  ok := case
    when p_status = 'preparing' then i.status = 'pending'
    when p_status = 'ready' then i.status in ('pending','preparing')
    when p_status = 'delivered' then i.status = 'ready'
    when p_status = 'pending' then i.status in ('preparing','ready')  -- undo
    when p_status = 'cancelled' then i.status <> 'cancelled' and i.status <> 'delivered'
    else false end;
  if not ok then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if p_status in ('preparing','ready','pending') then
    if not (app.has_perm(o.business_id, 'kitchen.operate') or app.has_perm(o.business_id, 'orders.manage')) then
      raise exception 'forbidden' using errcode = '42501'; end if;
  elsif p_status = 'delivered' then
    if not (app.has_perm(o.business_id, 'orders.serve') or app.has_perm(o.business_id, 'orders.manage')) then
      raise exception 'forbidden' using errcode = '42501'; end if;
  else
    perform app.require_perm(o.business_id, 'orders.manage');
    if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  end if;
  if o.status = 'new' and p_status in ('preparing','ready') then
    update public.orders set status = 'accepted', accepted_at = now(), accepted_by = auth.uid() where id = o.id;
    insert into public.order_status_history(order_id, from_status, to_status, actor_user_id) values (o.id, 'new', 'accepted', auth.uid());
  end if;
  update public.order_items set status = p_status,
    started_at = case when p_status = 'preparing' then now() when p_status = 'pending' then null else started_at end,
    ready_at = case when p_status = 'ready' then now() when p_status = 'pending' then null else ready_at end,
    delivered_at = case when p_status = 'delivered' then now() else delivered_at end,
    cancel_reason = case when p_status = 'cancelled' then p_reason else cancel_reason end
  where id = p_item;
  insert into public.order_status_history(order_id, order_item_id, from_status, to_status, reason, actor_user_id)
    values (o.id, p_item, i.status, p_status, p_reason, auth.uid());
  if p_status = 'cancelled' then
    perform app.audit(o.business_id, 'order_item.cancelled', 'order_item', p_item::text,
      jsonb_build_object('order', o.code, 'line_total_cents', i.line_total_cents), p_reason);
  end if;
  perform app.recompute_order_status(o.id);
  if p_status = 'ready' and (select status from public.orders where id = o.id) = 'ready' then
    perform app.notify(o.business_id, 'order_ready', 'Pedido listo', o.code, '/service', 'waiter', 'order', o.id::text);
  end if;
end $$;

create or replace function public.staff_resolve_request(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select * into r from public.service_requests where id = p_request for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(r.business_id, 'orders.serve');
  if r.status = 'resolved' then return; end if;
  update public.service_requests set status = 'resolved', resolved_at = now(), resolved_by = auth.uid() where id = p_request;
  perform app.signal(r.business_id, 'service_requests', p_request::text);
end $$;

-- Move a whole session (all its orders) to another free table.
create or replace function public.staff_transfer_session(p_session uuid, p_target_table uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare s record; t record;
begin
  select * into s from public.table_sessions where id = p_session for update;
  if not found or s.status <> 'open' then raise exception 'session_not_open' using errcode = 'P0001'; end if;
  perform app.require_perm(s.business_id, 'tables.operate');
  select * into t from public.dining_tables where id = p_target_table and business_id = s.business_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.table_sessions where table_id = p_target_table and status = 'open') then
    raise exception 'target_occupied' using errcode = 'P0001';
  end if;
  update public.table_sessions set table_id = p_target_table where id = p_session;
  update public.orders set table_id = p_target_table where table_session_id = p_session;
  update public.service_requests set table_id = p_target_table where table_session_id = p_session;
  update public.dining_tables set service_status = 'needs_cleaning' where id = s.table_id;
  perform app.audit(s.business_id, 'table.transferred', 'table_session', p_session::text,
    jsonb_build_object('from', s.table_id, 'to', p_target_table), p_reason);
  perform app.signal(s.business_id, 'tables', null);
end $$;

grant execute on function public.staff_open_table(uuid, int, boolean, boolean), public.staff_close_table(uuid, text, boolean),
  public.staff_set_table_status(uuid, text), public.staff_rotate_table_token(uuid),
  public.staff_create_order(uuid, text, jsonb, text, text), public.staff_order_action(uuid, text, text),
  public.staff_item_status(uuid, text, text), public.staff_resolve_request(uuid),
  public.staff_transfer_session(uuid, uuid, text) to authenticated;
revoke execute on function public.staff_open_table(uuid, int, boolean, boolean), public.staff_close_table(uuid, text, boolean),
  public.staff_set_table_status(uuid, text), public.staff_rotate_table_token(uuid),
  public.staff_create_order(uuid, text, jsonb, text, text), public.staff_order_action(uuid, text, text),
  public.staff_item_status(uuid, text, text), public.staff_resolve_request(uuid),
  public.staff_transfer_session(uuid, uuid, text) from public, anon;

-- ---------------------------------------------------------------------------
-- RLS (reads). All writes go through the functions above.
-- ---------------------------------------------------------------------------
alter table public.dining_areas enable row level security;
alter table public.dining_tables enable row level security;
alter table public.table_sessions enable row level security;
alter table public.guest_sessions enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_modifiers enable row level security;
alter table public.order_status_history enable row level security;
alter table public.service_requests enable row level security;

create policy areas_staff on public.dining_areas for select to authenticated using (app.is_staff(business_id));
create policy areas_manage on public.dining_areas for all to authenticated
  using (app.has_perm(business_id, 'tables.manage')) with check (app.has_perm(business_id, 'tables.manage'));
create policy tables_staff on public.dining_tables for select to authenticated using (app.is_staff(business_id));
create policy tables_manage on public.dining_tables for all to authenticated
  using (app.has_perm(business_id, 'tables.manage')) with check (app.has_perm(business_id, 'tables.manage'));
create policy sessions_staff on public.table_sessions for select to authenticated using (app.is_staff(business_id));
create policy orders_staff on public.orders for select to authenticated
  using (app.has_perm(business_id, 'orders.view') or app.has_perm(business_id, 'kitchen.operate'));
create policy order_items_staff on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
    and (app.has_perm(o.business_id, 'orders.view') or app.has_perm(o.business_id, 'kitchen.operate'))));
create policy order_item_mods_staff on public.order_item_modifiers for select to authenticated
  using (exists (select 1 from public.order_items i join public.orders o on o.id = i.order_id where i.id = order_item_id
    and (app.has_perm(o.business_id, 'orders.view') or app.has_perm(o.business_id, 'kitchen.operate'))));
create policy order_history_staff on public.order_status_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and app.has_perm(o.business_id, 'orders.view')));
create policy service_requests_staff on public.service_requests for select to authenticated
  using (app.has_perm(business_id, 'orders.serve') or app.has_perm(business_id, 'orders.view'));
grant select on public.dining_areas, public.dining_tables, public.table_sessions, public.orders, public.order_items,
  public.order_item_modifiers, public.order_status_history, public.service_requests to authenticated;
grant insert, update, delete on public.dining_areas to authenticated;
grant insert, update (label, capacity, area_id, grid_x, grid_y, active, location_id) on public.dining_tables to authenticated;
-- guest_sessions: no policies => only reachable via SECURITY DEFINER functions.

-- ============================================================================
-- NIDO — 0004 Reservations, capacity, availability, playroom visits.
--
-- Overbooking prevention
--   Every write that consumes capacity of a resource (public request, staff
--   booking, confirmation, reschedule, walk-in check-in) first takes
--   pg_advisory_xact_lock(resource) and then recomputes the PEAK occupancy of
--   the requested window from the database. Two concurrent requests for the
--   last spot are therefore serialized: the second one sees the first one's
--   row and fails with 'capacity_exceeded'.
--
--   Pending requests hold capacity until hold_expires_at. Availability and
--   capacity checks ignore expired holds even before the cleanup job marks
--   them 'expired'.
-- ============================================================================

create table public.bookable_resources (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  location_id uuid references public.locations(id) on delete restrict,
  key text not null check (key ~ '^[a-z_]{2,30}$'),
  name jsonb not null check (app.valid_i18n(name)),
  capacity_children int check (capacity_children >= 0),
  capacity_adults int check (capacity_adults >= 0),
  capacity_total int check (capacity_total >= 0),
  -- absolute safety ceiling: not even an authorized override may exceed it
  hard_max_total int check (hard_max_total >= 0),
  show_exact_spots boolean not null default false,
  active boolean not null default true,
  unique (business_id, key)
);

create table public.business_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  resource_id uuid references public.bookable_resources(id) on delete cascade, -- null = whole business
  weekday int not null check (weekday between 0 and 6),
  open_time time not null,
  close_time time not null,
  check (open_time < close_time)
);
create index business_hours_lookup on public.business_hours(business_id, weekday);

create table public.special_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  resource_id uuid references public.bookable_resources(id) on delete cascade,
  day date not null,
  closed boolean not null default true,
  open_time time,
  close_time time,
  note jsonb not null default '{}'::jsonb check (app.valid_i18n(note, false)),
  check (closed or (open_time is not null and close_time is not null and open_time < close_time))
);
create index special_hours_day on public.special_hours(business_id, day);

create table public.booking_types (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  key text not null check (key ~ '^[a-z_]{2,30}$'),
  name jsonb not null check (app.valid_i18n(name)),
  description jsonb not null default '{}'::jsonb check (app.valid_i18n(description, false)),
  resource_id uuid not null references public.bookable_resources(id) on delete restrict,
  durations_minutes int[] not null default '{60,120}' check (array_length(durations_minutes, 1) >= 1),
  slot_interval_minutes int not null default 30 check (slot_interval_minutes between 5 and 240),
  cleanup_minutes int not null default 0 check (cleanup_minutes between 0 and 240),
  hold_minutes int not null default 30 check (hold_minutes between 5 and 2880),
  lead_time_minutes int not null default 60 check (lead_time_minutes >= 0),
  max_days_ahead int not null default 60 check (max_days_ahead between 1 and 365),
  min_children int not null default 1 check (min_children >= 0),
  max_children int not null default 10 check (max_children >= 1),
  min_adults int not null default 1 check (min_adults >= 0),
  max_adults int not null default 10 check (max_adults >= 0),
  included_adults_per_booking int not null default 1 check (included_adults_per_booking >= 0),
  exclusive boolean not null default false, -- books the whole resource (private party)
  sibling_discount_bps int not null default 0 check (sibling_discount_bps between 0 and 10000),
  public boolean not null default true,
  active boolean not null default true,
  sort_order int not null default 0,
  unique (business_id, key)
);

create table public.booking_rates (
  id uuid primary key default gen_random_uuid(),
  booking_type_id uuid not null references public.booking_types(id) on delete cascade,
  kind text not null check (kind in ('child_session','child_hour','adult_extra','flat','extra_time_child_30')),
  label jsonb not null check (app.valid_i18n(label)),
  amount_cents bigint not null check (amount_cents >= 0),
  days text not null default 'all' check (days in ('all','weekday','weekend')),
  active boolean not null default true,
  is_demo boolean not null default false
);

create table public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  resource_id uuid references public.bookable_resources(id) on delete cascade, -- null = all resources
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  kind text not null default 'manual' check (kind in ('manual','private_event','maintenance','holiday')),
  capacity_reduction int check (capacity_reduction > 0), -- null => fully blocked
  reason text,
  event_booking_id uuid,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  check (starts_at < ends_at)
);
create index availability_blocks_range on public.availability_blocks(business_id, starts_at, ends_at);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  full_name text not null check (length(full_name) between 2 and 120),
  phone text check (phone ~ '^\+?[0-9 ()-]{7,20}$'),
  phone_normalized text,
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  admin_notes text check (length(admin_notes) <= 1000),
  marketing_consent boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customers_phone on public.customers(business_id, phone_normalized);
create trigger t_customers_touch before update on public.customers for each row execute function app.touch_updated_at();

create table public.customer_consents (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  kind text not null check (kind in ('policies','privacy','marketing')),
  granted boolean not null,
  version text,
  created_at timestamptz not null default now()
);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  location_id uuid references public.locations(id) on delete restrict,
  code text not null,
  booking_type_id uuid not null references public.booking_types(id) on delete restrict,
  resource_id uuid not null references public.bookable_resources(id) on delete restrict,
  customer_id uuid references public.customers(id) on delete set null,
  status text not null default 'pending' check (status in
    ('draft','pending','confirmed','rejected','cancelled','expired','checked_in','in_progress','completed','no_show')),
  start_at timestamptz not null,
  end_at timestamptz not null,
  children int not null check (children between 0 and 200),
  adults int not null check (adults between 0 and 200),
  contact_name text not null check (length(contact_name) between 2 and 120),
  contact_phone text not null check (contact_phone ~ '^\+?[0-9 ()-]{7,20}$'),
  contact_email text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  notes text check (length(notes) <= 500),
  source text not null default 'web' check (source in ('web','phone','whatsapp','walk_in','staff')),
  policies_accepted_at timestamptz,
  hold_expires_at timestamptz,
  price_estimate_cents bigint check (price_estimate_cents >= 0),
  cancel_reason text,
  whatsapp_opened_at timestamptz, -- informative only; NOT proof that a message was sent
  idempotency_key text unique,
  created_by uuid references auth.users(id),
  confirmed_by uuid references auth.users(id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  is_demo boolean not null default false,
  unique (business_id, code),
  check (start_at < end_at)
);
create index reservations_resource_range on public.reservations(resource_id, start_at, end_at)
  where status in ('pending','confirmed','checked_in','in_progress');
create index reservations_business_start on public.reservations(business_id, start_at);
create index reservations_phone on public.reservations(business_id, contact_phone);
create trigger t_reservations_touch before update on public.reservations for each row execute function app.touch_updated_at();

create table public.reservation_status_history (
  id bigint generated always as identity primary key,
  reservation_id uuid not null references public.reservations(id) on delete restrict,
  from_status text,
  to_status text not null,
  reason text,
  changes jsonb,
  actor_user_id uuid,
  created_at timestamptz not null default now()
);
create index reservation_history_res on public.reservation_status_history(reservation_id, created_at);

create table public.playroom_visits (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  resource_id uuid not null references public.bookable_resources(id) on delete restrict,
  reservation_id uuid references public.reservations(id) on delete restrict,
  label text not null check (length(label) between 1 and 60), -- e.g. adult's first name; no child data
  children int not null check (children between 0 and 200),
  adults int not null check (adults between 0 and 200),
  status text not null default 'active' check (status in ('active','finished','cancelled')),
  checked_in_at timestamptz not null default now(),
  expected_end_at timestamptz,
  checked_out_at timestamptz,
  purchased_minutes int check (purchased_minutes > 0),
  extra_minutes int not null default 0 check (extra_minutes >= 0),
  charge_estimate_cents bigint,
  over_capacity_override boolean not null default false,
  override_reason text,
  notes text check (length(notes) <= 300),
  created_by uuid references auth.users(id)
);
create index playroom_visits_active on public.playroom_visits(resource_id, status);
create unique index playroom_visits_one_per_res on public.playroom_visits(reservation_id) where reservation_id is not null and status <> 'cancelled';

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  area text not null check (area in ('playroom','cafe','cash','other')),
  description text not null check (length(description) between 3 and 1000),
  visit_id uuid references public.playroom_visits(id) on delete set null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Capacity engine
-- ---------------------------------------------------------------------------
-- Intervals that consume capacity of a resource, ignoring expired holds.
create or replace function app.capacity_intervals(p_resource uuid, p_from timestamptz, p_to timestamptz, p_exclude_res uuid default null)
returns table(starts_at timestamptz, ends_at timestamptz, children int, adults int, exclusive boolean)
language sql stable security definer set search_path = '' as $$
  select r.start_at, r.end_at + make_interval(mins => case when bt.exclusive then bt.cleanup_minutes else 0 end),
         r.children, r.adults, bt.exclusive
  from public.reservations r join public.booking_types bt on bt.id = r.booking_type_id
  where r.resource_id = p_resource
    and (p_exclude_res is null or r.id <> p_exclude_res)
    and (r.status = 'confirmed' or (r.status = 'pending' and r.hold_expires_at > now()))
    and r.start_at < p_to and r.end_at + make_interval(mins => case when bt.exclusive then bt.cleanup_minutes else 0 end) > p_from
  union all
  select v.checked_in_at, coalesce(v.checked_out_at, greatest(v.expected_end_at, now() + interval '1 minute'), now() + interval '1 hour'),
         v.children, v.adults, false
  from public.playroom_visits v
  where v.resource_id = p_resource and v.status = 'active'
    and v.checked_in_at < p_to
    and coalesce(v.checked_out_at, greatest(v.expected_end_at, now() + interval '1 minute'), now() + interval '1 hour') > p_from
$$;

-- Peak occupancy within [from, to).
create or replace function app.peak_occupancy(p_resource uuid, p_from timestamptz, p_to timestamptz, p_exclude_res uuid default null)
returns table(peak_children int, peak_adults int, peak_total int, has_exclusive boolean)
language sql stable security definer set search_path = '' as $$
  with iv as (select * from app.capacity_intervals(p_resource, p_from, p_to, p_exclude_res)),
  pts as (select p_from as p union select starts_at from iv where starts_at > p_from and starts_at < p_to),
  occ as (
    select pts.p,
      coalesce(sum(iv.children) filter (where iv.starts_at <= pts.p and iv.ends_at > pts.p), 0)::int as c,
      coalesce(sum(iv.adults) filter (where iv.starts_at <= pts.p and iv.ends_at > pts.p), 0)::int as a
    from pts left join iv on true group by pts.p)
  select coalesce(max(c), 0), coalesce(max(a), 0), coalesce(max(c + a), 0), coalesce((select bool_or(exclusive) from iv), false)
  from occ
$$;

-- Blocks overlapping the window: fully_blocked, kind and summed capacity reduction.
create or replace function app.block_state(p_business uuid, p_resource uuid, p_from timestamptz, p_to timestamptz)
returns table(fully_blocked boolean, block_kind text, reduction int)
language sql stable security definer set search_path = '' as $$
  select coalesce(bool_or(capacity_reduction is null), false),
         (array_agg(kind order by (capacity_reduction is null) desc))[1],
         coalesce(sum(capacity_reduction), 0)::int
  from public.availability_blocks
  where business_id = p_business and (resource_id is null or resource_id = p_resource)
    and starts_at < p_to and ends_at > p_from
$$;

-- Opening window(s) for a resource on a local date (special hours override weekly hours).
create or replace function app.opening_windows(p_business uuid, p_resource uuid, p_day date)
returns table(opens_at timestamptz, closes_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare tz text; sp record;
begin
  select timezone into tz from public.businesses where id = p_business;
  select * into sp from public.special_hours where business_id = p_business and day = p_day
    and (resource_id is null or resource_id = p_resource) order by (resource_id is null) limit 1;
  if found then
    if sp.closed then return; end if;
    return query select (p_day + sp.open_time) at time zone tz, (p_day + sp.close_time) at time zone tz;
    return;
  end if;
  -- resource-specific hours win over business hours when present
  if exists (select 1 from public.business_hours where business_id = p_business and resource_id = p_resource) then
    return query select (p_day + h.open_time) at time zone tz, (p_day + h.close_time) at time zone tz
      from public.business_hours h where h.business_id = p_business and h.resource_id = p_resource
        and h.weekday = extract(dow from p_day)::int order by h.open_time;
  else
    return query select (p_day + h.open_time) at time zone tz, (p_day + h.close_time) at time zone tz
      from public.business_hours h where h.business_id = p_business and h.resource_id is null
        and h.weekday = extract(dow from p_day)::int order by h.open_time;
  end if;
end $$;

-- Validates a requested booking window against rules & capacity. Raises on failure.
-- Must be called AFTER taking the resource lock when used for writes.
create or replace function app.assert_bookable(p_type public.booking_types, p_start timestamptz, p_end timestamptz,
  p_children int, p_adults int, p_exclude_res uuid, p_is_staff boolean)
returns void language plpgsql stable security definer set search_path = '' as $$
declare res public.bookable_resources; tz text; local_day date; ok_window boolean; blk record; occ record; cap_c int; cap_a int; cap_t int;
begin
  select * into res from public.bookable_resources where id = p_type.resource_id;
  select timezone into tz from public.businesses where id = p_type.business_id;
  if not res.active or not p_type.active then raise exception 'booking_type_inactive' using errcode = 'P0001'; end if;
  if p_start < now() then raise exception 'date_in_past' using errcode = 'P0001'; end if;
  if not p_is_staff then
    if p_start < now() + make_interval(mins => p_type.lead_time_minutes) then raise exception 'too_soon' using errcode = 'P0001'; end if;
    if p_start > now() + make_interval(days => p_type.max_days_ahead) then raise exception 'too_far' using errcode = 'P0001'; end if;
  end if;
  if p_children < p_type.min_children or p_children > p_type.max_children then raise exception 'invalid_children' using errcode = 'P0001'; end if;
  if p_adults < p_type.min_adults or p_adults > p_type.max_adults then raise exception 'invalid_adults' using errcode = 'P0001'; end if;
  local_day := (p_start at time zone tz)::date;
  select exists (select 1 from app.opening_windows(p_type.business_id, res.id, local_day) w
    where p_start >= w.opens_at and p_end <= w.closes_at) into ok_window;
  if not ok_window then raise exception 'outside_opening_hours' using errcode = 'P0001'; end if;
  select * into blk from app.block_state(p_type.business_id, res.id, p_start, p_end);
  if blk.fully_blocked then
    raise exception 'slot_blocked' using errcode = 'P0001', detail = coalesce(blk.block_kind, 'manual');
  end if;
  select * into occ from app.peak_occupancy(res.id, p_start, p_end + make_interval(mins => case when p_type.exclusive then p_type.cleanup_minutes else 0 end), p_exclude_res);
  if occ.has_exclusive then raise exception 'capacity_exceeded' using errcode = 'P0001', detail = 'exclusive'; end if;
  if p_type.exclusive then
    if occ.peak_total > 0 then raise exception 'capacity_exceeded' using errcode = 'P0001', detail = 'resource_in_use'; end if;
    return;
  end if;
  cap_c := case when res.capacity_children is null then null else res.capacity_children - blk.reduction end;
  cap_a := res.capacity_adults;
  cap_t := case when res.capacity_total is null then null else res.capacity_total - blk.reduction end;
  if (cap_c is not null and occ.peak_children + p_children > cap_c)
     or (cap_a is not null and occ.peak_adults + p_adults > cap_a)
     or (cap_t is not null and occ.peak_total + p_children + p_adults > cap_t) then
    raise exception 'capacity_exceeded' using errcode = 'P0001';
  end if;
end $$;
revoke all on function app.assert_bookable(public.booking_types, timestamptz, timestamptz, int, int, uuid, boolean) from public;

create or replace function app.lock_resource(p_resource uuid) returns void
language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtext('capacity:' || p_resource::text));
$$;
revoke all on function app.lock_resource(uuid) from public;

-- Price estimate (server-side). Returns null when no active rates exist.
create or replace function public.booking_quote(p_type_id uuid, p_start timestamptz, p_minutes int, p_children int, p_adults int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare bt public.booking_types; tz text; dow int; r record; total bigint := 0; lines jsonb := '[]'::jsonb; amt bigint; n int := 0;
  hours numeric; extra_adults int; disc bigint := 0;
begin
  select * into bt from public.booking_types where id = p_type_id;
  if not found then return null; end if;
  select timezone into tz from public.businesses where id = bt.business_id;
  dow := extract(dow from (p_start at time zone tz))::int;
  hours := p_minutes / 60.0;
  extra_adults := greatest(0, p_adults - bt.included_adults_per_booking);
  for r in select * from public.booking_rates where booking_type_id = p_type_id and active
      and (days = 'all' or (days = 'weekend' and dow in (0,6)) or (days = 'weekday' and dow between 1 and 5)) loop
    n := n + 1;
    amt := case r.kind
      when 'child_session' then r.amount_cents * p_children
      when 'child_hour' then round(r.amount_cents * p_children * hours)::bigint
      when 'adult_extra' then r.amount_cents * extra_adults
      when 'flat' then r.amount_cents
      else 0 end;
    if amt > 0 then
      total := total + amt;
      lines := lines || jsonb_build_object('label', r.label, 'kind', r.kind, 'amount_cents', amt, 'is_demo', r.is_demo);
    end if;
  end loop;
  if n = 0 then return null; end if;
  if bt.sibling_discount_bps > 0 and p_children > 1 then
    -- discount applies to child charges for every child after the first
    disc := round((select coalesce(sum((l ->> 'amount_cents')::bigint), 0) from jsonb_array_elements(lines) l
      where l ->> 'kind' in ('child_session','child_hour')) * (p_children - 1)::numeric / p_children * bt.sibling_discount_bps / 10000)::bigint;
    if disc > 0 then
      total := total - disc;
      lines := lines || jsonb_build_object('label', jsonb_build_object('es','Descuento hermanos','en','Sibling discount'), 'kind', 'discount', 'amount_cents', -disc);
    end if;
  end if;
  return jsonb_build_object('total_cents', total, 'lines', lines, 'currency', 'GTQ');
end $$;

-- ---------------------------------------------------------------------------
-- Public availability
-- ---------------------------------------------------------------------------
-- Slot list for a type & local date. status: available | limited | full | blocked | private_event | past
create or replace function public.booking_day_slots(p_business uuid, p_type_key text, p_day date, p_minutes int default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare bt public.booking_types; res public.bookable_resources; w record; s timestamptz; e timestamptz; mins int;
  slots jsonb := '[]'::jsonb; occ record; blk record; status text; remaining int; cap int;
begin
  select * into bt from public.booking_types where business_id = p_business and key = p_type_key and active and public;
  if not found then return null; end if;
  select * into res from public.bookable_resources where id = bt.resource_id;
  mins := coalesce(p_minutes, bt.durations_minutes[1]);
  if not (mins = any(bt.durations_minutes)) then mins := bt.durations_minutes[1]; end if;
  for w in select * from app.opening_windows(p_business, res.id, p_day) loop
    s := w.opens_at;
    while s + make_interval(mins => mins) <= w.closes_at loop
      e := s + make_interval(mins => mins);
      select * into blk from app.block_state(p_business, res.id, s, e);
      select * into occ from app.peak_occupancy(res.id, s, e + make_interval(mins => case when bt.exclusive then bt.cleanup_minutes else 0 end));
      cap := coalesce(res.capacity_children, res.capacity_total);
      remaining := null;
      if s < now() + make_interval(mins => bt.lead_time_minutes) then status := 'past';
      elsif blk.fully_blocked then status := case when blk.block_kind = 'private_event' then 'private_event' else 'blocked' end;
      elsif occ.has_exclusive then status := 'private_event';
      elsif bt.exclusive then status := case when occ.peak_total > 0 then 'full' else 'available' end;
      else
        remaining := case when res.capacity_children is not null then res.capacity_children - blk.reduction - occ.peak_children
                          when res.capacity_total is not null then res.capacity_total - blk.reduction - occ.peak_total end;
        status := case when remaining is null then 'available'
                       when remaining < bt.min_children or remaining <= 0 then 'full'
                       when remaining <= greatest(2, cap * 0.25) then 'limited'
                       else 'available' end;
      end if;
      slots := slots || jsonb_build_object('start', s, 'end', e, 'status', status,
        'remaining', case when res.show_exact_spots then greatest(remaining, 0) end);
      s := s + make_interval(mins => bt.slot_interval_minutes);
    end loop;
  end loop;
  return jsonb_build_object('type', bt.key, 'minutes', mins, 'slots', slots);
end $$;

-- Day statuses for a month: available | limited | full | closed | blocked | private_event | past | out_of_range
create or replace function public.booking_month(p_business uuid, p_type_key text, p_month date, p_minutes int default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare bt public.booking_types; d date; tz text; today date; slots jsonb; st text; out jsonb := '[]'::jsonb; n_av int; n_lim int; n_pe int; n_bl int; n_all int;
begin
  select * into bt from public.booking_types where business_id = p_business and key = p_type_key and active and public;
  if not found then return null; end if;
  select timezone into tz from public.businesses where id = p_business;
  today := (now() at time zone tz)::date;
  for d in select generate_series(date_trunc('month', p_month)::date, (date_trunc('month', p_month) + interval '1 month - 1 day')::date, interval '1 day')::date loop
    if d < today then st := 'past';
    elsif d > today + bt.max_days_ahead then st := 'out_of_range';
    elsif not exists (select 1 from app.opening_windows(p_business, bt.resource_id, d)) then st := 'closed';
    else
      slots := public.booking_day_slots(p_business, p_type_key, d, p_minutes) -> 'slots';
      select count(*) filter (where x ->> 'status' = 'available'), count(*) filter (where x ->> 'status' = 'limited'),
             count(*) filter (where x ->> 'status' = 'private_event'), count(*) filter (where x ->> 'status' = 'blocked'),
             count(*) filter (where x ->> 'status' <> 'past')
        into n_av, n_lim, n_pe, n_bl, n_all from jsonb_array_elements(slots) x;
      st := case when n_all = 0 then 'past'
                 when n_av > 0 then 'available'
                 when n_lim > 0 then 'limited'
                 when n_pe = n_all then 'private_event'
                 when n_bl + n_pe = n_all then 'blocked'
                 else 'full' end;
    end if;
    out := out || jsonb_build_object('day', d, 'status', st);
  end loop;
  return jsonb_build_object('type', bt.key, 'days', out);
end $$;

-- Live status of the playroom right now (for the public badge).
create or replace function public.playroom_live_status(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare res public.bookable_resources; tz text; open_now boolean; blk record; occ record; remaining int; st text;
begin
  select * into res from public.bookable_resources where business_id = p_business and key = 'playroom' and active;
  if not found then return null; end if;
  select timezone into tz from public.businesses where id = p_business;
  if app.flag_enabled(p_business, 'playroom_temporarily_closed') then
    return jsonb_build_object('status', 'temporarily_closed');
  end if;
  select exists (select 1 from app.opening_windows(p_business, res.id, (now() at time zone tz)::date) w
    where now() >= w.opens_at and now() < w.closes_at) into open_now;
  if not open_now then return jsonb_build_object('status', 'outside_hours'); end if;
  select * into blk from app.block_state(p_business, res.id, now(), now() + interval '1 minute');
  if blk.fully_blocked then return jsonb_build_object('status', case when blk.block_kind = 'private_event' then 'private_event' else 'temporarily_closed' end); end if;
  select * into occ from app.peak_occupancy(res.id, now(), now() + interval '1 minute');
  if occ.has_exclusive then return jsonb_build_object('status', 'private_event'); end if;
  remaining := coalesce(res.capacity_children, res.capacity_total) - blk.reduction
    - case when res.capacity_children is not null then occ.peak_children else occ.peak_total end;
  st := case when remaining is null then 'available' when remaining <= 0 then 'full'
             when remaining <= greatest(2, coalesce(res.capacity_children, res.capacity_total) * 0.25) then 'limited' else 'available' end;
  return jsonb_build_object('status', st, 'remaining', case when res.show_exact_spots then greatest(remaining, 0) end);
end $$;

-- ---------------------------------------------------------------------------
-- Create reservation (public or staff)
-- ---------------------------------------------------------------------------
create or replace function app.normalize_phone(p text) returns text language sql immutable as $$
  select regexp_replace(coalesce(p, ''), '[^0-9+]', '', 'g')
$$;

create or replace function app.upsert_customer(p_business uuid, p_name text, p_phone text, p_email text, p_is_demo boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare cid uuid; np text := app.normalize_phone(p_phone);
begin
  select id into cid from public.customers where business_id = p_business and phone_normalized = np order by created_at limit 1;
  if cid is null then
    insert into public.customers(business_id, full_name, phone, phone_normalized, email, is_demo)
      values (p_business, p_name, p_phone, np, nullif(p_email, ''), p_is_demo) returning id into cid;
  else
    update public.customers set email = coalesce(email, nullif(p_email, '')) where id = cid;
  end if;
  return cid;
end $$;
revoke all on function app.upsert_customer(uuid, text, text, text, boolean) from public;

-- p_contact: {"name": "...", "phone": "...", "email": "..."}
create or replace function public.create_reservation(p_business uuid, p_type_key text, p_start timestamptz, p_minutes int,
  p_children int, p_adults int, p_contact jsonb, p_notes text, p_accept_policies boolean, p_idempotency_key text,
  p_source text default 'web', p_confirm boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare bt public.booking_types; is_staff boolean; prev jsonb; e timestamptz; rid uuid; code text; quote jsonb; res jsonb;
  cname text := trim(coalesce(p_contact ->> 'name', '')); cphone text := trim(coalesce(p_contact ->> 'phone', ''));
  cemail text := nullif(trim(coalesce(p_contact ->> 'email', '')), ''); cust uuid; st text; is_demo boolean;
begin
  if p_idempotency_key is null or length(p_idempotency_key) < 16 or length(p_idempotency_key) > 100 then
    raise exception 'invalid_idempotency_key' using errcode = '22023';
  end if;
  select response into prev from public.idempotency_keys where key = p_idempotency_key;
  if found then return prev || jsonb_build_object('replayed', true); end if;
  if not app.flag_enabled(p_business, 'reservations') then raise exception 'reservations_disabled' using errcode = 'P0001'; end if;
  is_staff := app.has_perm(p_business, 'reservations.manage');
  select * into bt from public.booking_types where business_id = p_business and key = p_type_key;
  if not found then raise exception 'booking_type_not_found' using errcode = 'P0002'; end if;
  if not is_staff then
    if not bt.public then raise exception 'booking_type_not_found' using errcode = 'P0002'; end if;
    if p_source <> 'web' or p_confirm then raise exception 'forbidden' using errcode = '42501'; end if;
    if not coalesce(p_accept_policies, false) then raise exception 'policies_not_accepted' using errcode = 'P0001'; end if;
    if not app.rate_limit('resv:' || app.normalize_phone(cphone), 4, interval '1 hour')
       or not app.rate_limit('resv:global:' || p_business::text, 120, interval '10 minutes') then
      raise exception 'rate_limited' using errcode = 'P0001';
    end if;
  elsif p_source not in ('web','phone','whatsapp','walk_in','staff') then
    raise exception 'invalid_source' using errcode = '22023';
  end if;
  if length(cname) < 2 or length(cname) > 120 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if cphone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'invalid_phone' using errcode = '22023'; end if;
  if cemail is not null and cemail !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email' using errcode = '22023'; end if;
  if not (p_minutes = any(bt.durations_minutes)) then raise exception 'invalid_duration' using errcode = 'P0001'; end if;
  e := p_start + make_interval(mins => p_minutes);

  perform app.lock_resource(bt.resource_id);
  -- re-check idempotency inside the lock (concurrent double submit)
  select response into prev from public.idempotency_keys where key = p_idempotency_key;
  if found then return prev || jsonb_build_object('replayed', true); end if;
  perform app.assert_bookable(bt, p_start, e, p_children, p_adults, null, is_staff);

  select b.is_demo into is_demo from public.businesses b where b.id = p_business;
  cust := app.upsert_customer(p_business, cname, cphone, cemail, is_demo);
  if coalesce(p_accept_policies, false) then
    insert into public.customer_consents(customer_id, kind, granted, version) values (cust, 'policies', true, 'v1');
  end if;
  quote := public.booking_quote(bt.id, p_start, p_minutes, p_children, p_adults);
  code := app.next_code(p_business, 'reservation', 'NIDO-');
  st := case when is_staff and p_confirm then 'confirmed' else 'pending' end;
  insert into public.reservations(business_id, code, booking_type_id, resource_id, customer_id, status, start_at, end_at,
    children, adults, contact_name, contact_phone, contact_email, notes, source, policies_accepted_at, hold_expires_at,
    price_estimate_cents, idempotency_key, created_by, confirmed_by, confirmed_at, is_demo)
  values (p_business, code, bt.id, bt.resource_id, cust, st, p_start, e, p_children, p_adults, cname, cphone, cemail,
    left(nullif(trim(coalesce(p_notes, '')), ''), 500), p_source,
    case when coalesce(p_accept_policies, false) then now() end,
    case when st = 'pending' then now() + make_interval(mins => bt.hold_minutes) end,
    (quote ->> 'total_cents')::bigint, p_idempotency_key, auth.uid(),
    case when st = 'confirmed' then auth.uid() end, case when st = 'confirmed' then now() end, is_demo)
  returning id into rid;
  insert into public.reservation_status_history(reservation_id, to_status, actor_user_id, changes)
    values (rid, st, auth.uid(), jsonb_build_object('source', p_source));
  res := jsonb_build_object('ok', true, 'reservation_id', rid, 'code', code, 'status', st,
    'start_at', p_start, 'end_at', e, 'children', p_children, 'adults', p_adults,
    'price_estimate_cents', quote -> 'total_cents',
    'hold_expires_at', case when st = 'pending' then now() + make_interval(mins => bt.hold_minutes) end);
  insert into public.idempotency_keys(key, scope, business_id, response) values (p_idempotency_key, 'reservation', p_business, res);
  perform app.audit(p_business, 'reservation.created', 'reservation', rid::text,
    jsonb_build_object('code', code, 'source', p_source, 'status', st), null);
  perform app.notify(p_business, 'reservation_new', 'Nueva reservación ' || code,
    cname || ' · ' || p_children || ' niños, ' || p_adults || ' adultos', '/admin/reservations', 'reception', 'reservation', rid::text);
  perform app.signal(p_business, 'reservations', rid::text);
  return res;
end $$;

-- Public confirmation page lookup: code + phone must match. Returns minimal data.
create or replace function public.reservation_public_status(p_business uuid, p_code text, p_phone text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r record;
begin
  select r2.*, bt.name as type_name into r from public.reservations r2 join public.booking_types bt on bt.id = r2.booking_type_id
    where r2.business_id = p_business and r2.code = upper(trim(p_code))
      and app.normalize_phone(r2.contact_phone) = app.normalize_phone(p_phone);
  if not found then return null; end if;
  return jsonb_build_object('code', r.code, 'status',
      case when r.status = 'pending' and r.hold_expires_at <= now() then 'expired' else r.status end,
    'type_name', r.type_name, 'start_at', r.start_at, 'end_at', r.end_at, 'children', r.children, 'adults', r.adults,
    'price_estimate_cents', r.price_estimate_cents, 'hold_expires_at', r.hold_expires_at);
end $$;

create or replace function public.reservation_mark_whatsapp_opened(p_business uuid, p_code text, p_idempotency_key text) returns void
language sql security definer set search_path = '' as $$
  update public.reservations set whatsapp_opened_at = coalesce(whatsapp_opened_at, now())
  where business_id = p_business and code = p_code and idempotency_key = p_idempotency_key;
$$;

-- ---------------------------------------------------------------------------
-- Staff state machine
-- ---------------------------------------------------------------------------
create or replace function app.reservation_transition_allowed(p_from text, p_to text) returns boolean
language sql immutable as $$
  select (p_from, p_to) in (
    ('draft','pending'), ('draft','cancelled'),
    ('pending','confirmed'), ('pending','rejected'), ('pending','cancelled'), ('pending','expired'),
    ('expired','confirmed'), ('expired','cancelled'),
    ('confirmed','checked_in'), ('confirmed','cancelled'), ('confirmed','no_show'),
    ('checked_in','in_progress'), ('checked_in','completed'),
    ('in_progress','completed'))
$$;

create or replace function public.staff_reservation_transition(p_reservation uuid, p_to text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.reservations; bt public.booking_types; vid uuid; mins int;
begin
  select * into r from public.reservations where id = p_reservation for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_to in ('checked_in','in_progress','completed','no_show') then
    if not (app.has_perm(r.business_id, 'reception.operate') or app.has_perm(r.business_id, 'reservations.manage')) then
      raise exception 'forbidden' using errcode = '42501'; end if;
  else
    perform app.require_perm(r.business_id, 'reservations.manage');
  end if;
  if not app.reservation_transition_allowed(r.status, p_to) then
    raise exception 'invalid_transition' using errcode = 'P0001', detail = r.status || '->' || p_to;
  end if;
  if p_to in ('rejected','cancelled') and coalesce(trim(p_reason), '') = '' then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select * into bt from public.booking_types where id = r.booking_type_id;
  if p_to = 'confirmed' then
    perform app.lock_resource(r.resource_id);
    -- re-verify capacity excluding this reservation (it may have lost its hold)
    if r.start_at > now() then
      perform app.assert_bookable(bt, r.start_at, r.end_at, r.children, r.adults, r.id, true);
    end if;
    update public.reservations set status = 'confirmed', confirmed_by = auth.uid(), confirmed_at = now(), hold_expires_at = null where id = r.id;
  elsif p_to = 'no_show' then
    if now() < r.start_at then raise exception 'too_early_for_no_show' using errcode = 'P0001'; end if;
    update public.reservations set status = 'no_show' where id = r.id;
  elsif p_to = 'checked_in' then
    perform app.lock_resource(r.resource_id);
    mins := (extract(epoch from (r.end_at - r.start_at)) / 60)::int;
    insert into public.playroom_visits(business_id, resource_id, reservation_id, label, children, adults, checked_in_at, expected_end_at, purchased_minutes, created_by)
      values (r.business_id, r.resource_id, r.id, split_part(r.contact_name, ' ', 1), r.children, r.adults, now(),
        greatest(r.end_at, now() + make_interval(mins => mins)), mins, auth.uid())
      returning id into vid;
    update public.reservations set status = 'checked_in' where id = r.id;
  elsif p_to = 'completed' then
    update public.playroom_visits set status = 'finished', checked_out_at = coalesce(checked_out_at, now())
      where reservation_id = r.id and status = 'active';
    update public.reservations set status = 'completed' where id = r.id;
  else
    update public.reservations set status = p_to,
      cancel_reason = case when p_to in ('rejected','cancelled') then p_reason else cancel_reason end where id = r.id;
  end if;
  insert into public.reservation_status_history(reservation_id, from_status, to_status, reason, actor_user_id)
    values (r.id, r.status, p_to, p_reason, auth.uid());
  perform app.audit(r.business_id, 'reservation.' || p_to, 'reservation', r.id::text,
    jsonb_build_object('from', r.status, 'to', p_to, 'code', r.code), p_reason);
  if p_to = 'cancelled' then
    perform app.notify(r.business_id, 'reservation_cancelled', 'Reservación cancelada ' || r.code, coalesce(p_reason, ''), '/admin/reservations', 'reception', 'reservation', r.id::text);
  end if;
  perform app.signal(r.business_id, 'reservations', r.id::text);
  return jsonb_build_object('ok', true, 'status', p_to, 'visit_id', vid);
end $$;

create or replace function public.staff_reservation_reschedule(p_reservation uuid, p_start timestamptz, p_minutes int,
  p_children int, p_adults int, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.reservations; bt public.booking_types; e timestamptz;
begin
  select * into r from public.reservations where id = p_reservation for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(r.business_id, 'reservations.manage');
  if r.status not in ('pending','confirmed','expired') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  select * into bt from public.booking_types where id = r.booking_type_id;
  if not (p_minutes = any(bt.durations_minutes)) then raise exception 'invalid_duration' using errcode = 'P0001'; end if;
  e := p_start + make_interval(mins => p_minutes);
  perform app.lock_resource(r.resource_id);
  perform app.assert_bookable(bt, p_start, e, p_children, p_adults, r.id, true);
  update public.reservations set start_at = p_start, end_at = e, children = p_children, adults = p_adults,
    status = case when r.status = 'expired' then 'confirmed' else r.status end,
    hold_expires_at = case when r.status = 'pending' then greatest(coalesce(hold_expires_at, now()), now() + make_interval(mins => bt.hold_minutes)) else null end,
    price_estimate_cents = (public.booking_quote(bt.id, p_start, p_minutes, p_children, p_adults) ->> 'total_cents')::bigint
  where id = r.id;
  insert into public.reservation_status_history(reservation_id, from_status, to_status, reason, actor_user_id, changes)
    values (r.id, r.status, r.status, coalesce(p_reason, 'rescheduled'), auth.uid(),
      jsonb_build_object('from', jsonb_build_object('start', r.start_at, 'end', r.end_at, 'children', r.children, 'adults', r.adults),
                         'to', jsonb_build_object('start', p_start, 'end', e, 'children', p_children, 'adults', p_adults)));
  perform app.audit(r.business_id, 'reservation.rescheduled', 'reservation', r.id::text,
    jsonb_build_object('from', r.start_at, 'to', p_start), p_reason);
  perform app.signal(r.business_id, 'reservations', r.id::text);
  return jsonb_build_object('ok', true);
end $$;

-- Cleanup job: mark expired holds (availability already ignores them).
create or replace function public.expire_reservation_holds() returns int
language plpgsql security definer set search_path = '' as $$
declare n int; r record;
begin
  n := 0;
  for r in select id, business_id, status from public.reservations where status = 'pending' and hold_expires_at <= now() for update skip locked loop
    update public.reservations set status = 'expired' where id = r.id;
    insert into public.reservation_status_history(reservation_id, from_status, to_status, reason) values (r.id, 'pending', 'expired', 'hold_expired');
    perform app.signal(r.business_id, 'reservations', r.id::text);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Manual blocks
create or replace function public.staff_create_block(p_business uuid, p_resource uuid, p_start timestamptz, p_end timestamptz,
  p_kind text, p_reduction int, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare bid uuid; conflicts int;
begin
  perform app.require_perm(p_business, 'reservations.manage');
  if p_kind not in ('manual','maintenance','holiday','private_event') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  insert into public.availability_blocks(business_id, resource_id, starts_at, ends_at, kind, capacity_reduction, reason, created_by)
    values (p_business, p_resource, p_start, p_end, p_kind, p_reduction, p_reason, auth.uid()) returning id into bid;
  select count(*) into conflicts from public.reservations r where r.business_id = p_business
    and (p_resource is null or r.resource_id = p_resource) and r.status in ('pending','confirmed')
    and r.start_at < p_end and r.end_at > p_start;
  perform app.audit(p_business, 'availability.blocked', 'availability_block', bid::text,
    jsonb_build_object('start', p_start, 'end', p_end, 'kind', p_kind, 'reduction', p_reduction, 'conflicting_reservations', conflicts), p_reason);
  perform app.signal(p_business, 'reservations', null);
  return bid;
end $$;

create or replace function public.staff_delete_block(p_block uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  select * into b from public.availability_blocks where id = p_block;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(b.business_id, 'reservations.manage');
  if b.event_booking_id is not null then raise exception 'block_owned_by_event' using errcode = 'P0001'; end if;
  delete from public.availability_blocks where id = p_block;
  perform app.audit(b.business_id, 'availability.unblocked', 'availability_block', p_block::text,
    jsonb_build_object('start', b.starts_at, 'end', b.ends_at), null);
  perform app.signal(b.business_id, 'reservations', null);
end $$;

-- ---------------------------------------------------------------------------
-- Reception: walk-ins, extra time, checkout
-- ---------------------------------------------------------------------------
create or replace function public.reception_walk_in(p_business uuid, p_label text, p_children int, p_adults int, p_minutes int,
  p_override_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare res public.bookable_resources; occ record; blk record; vid uuid; over boolean := false; cap_c int; cap_t int;
begin
  if not (app.has_perm(p_business, 'reception.operate')) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into res from public.bookable_resources where business_id = p_business and key = 'playroom' and active;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_children < 0 or p_adults < 0 or p_children + p_adults = 0 then raise exception 'invalid_party' using errcode = '22023'; end if;
  if p_minutes is not null and (p_minutes < 15 or p_minutes > 720) then raise exception 'invalid_duration' using errcode = '22023'; end if;
  perform app.lock_resource(res.id);
  select * into blk from app.block_state(p_business, res.id, now(), now() + make_interval(mins => coalesce(p_minutes, 60)));
  if blk.fully_blocked then raise exception 'slot_blocked' using errcode = 'P0001'; end if;
  select * into occ from app.peak_occupancy(res.id, now(), now() + make_interval(mins => coalesce(p_minutes, 60)));
  if occ.has_exclusive then raise exception 'capacity_exceeded' using errcode = 'P0001', detail = 'exclusive'; end if;
  cap_c := res.capacity_children - blk.reduction; cap_t := res.capacity_total - blk.reduction;
  if (cap_c is not null and occ.peak_children + p_children > cap_c) or (cap_t is not null and occ.peak_total + p_children + p_adults > cap_t)
     or (res.capacity_adults is not null and occ.peak_adults + p_adults > res.capacity_adults) then
    if coalesce(trim(p_override_reason), '') = '' or not app.has_perm(p_business, 'playroom.override_capacity') then
      raise exception 'capacity_exceeded' using errcode = 'P0001';
    end if;
    over := true;
  end if;
  if res.hard_max_total is not null and occ.peak_total + p_children + p_adults > res.hard_max_total then
    raise exception 'hard_capacity_limit' using errcode = 'P0001';
  end if;
  insert into public.playroom_visits(business_id, resource_id, label, children, adults, expected_end_at, purchased_minutes,
    over_capacity_override, override_reason, created_by)
  values (p_business, res.id, left(trim(p_label), 60), p_children, p_adults,
    case when p_minutes is not null then now() + make_interval(mins => p_minutes) end, p_minutes, over, p_override_reason, auth.uid())
  returning id into vid;
  perform app.audit(p_business, case when over then 'playroom.walk_in_override' else 'playroom.walk_in' end, 'playroom_visit', vid::text,
    jsonb_build_object('children', p_children, 'adults', p_adults, 'minutes', p_minutes), p_override_reason);
  perform app.signal(p_business, 'occupancy', vid::text);
  return jsonb_build_object('ok', true, 'visit_id', vid, 'override', over);
end $$;

create or replace function public.reception_extend_visit(p_visit uuid, p_minutes int, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.playroom_visits; occ record; res public.bookable_resources;
begin
  select * into v from public.playroom_visits where id = p_visit for update;
  if not found or v.status <> 'active' then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not app.has_perm(v.business_id, 'reception.operate') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_minutes = 0 or abs(p_minutes) > 480 then raise exception 'invalid_duration' using errcode = '22023'; end if;
  if p_minutes < 0 and coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  select * into res from public.bookable_resources where id = v.resource_id;
  perform app.lock_resource(v.resource_id);
  if p_minutes > 0 then
    -- extension must fit in capacity of the added window
    select * into occ from app.peak_occupancy(v.resource_id, coalesce(v.expected_end_at, now()),
      coalesce(v.expected_end_at, now()) + make_interval(mins => p_minutes));
    -- occupancy above still includes this visit only until its current end, so add the party
    if (res.capacity_children is not null and occ.peak_children + v.children > res.capacity_children) then
      raise exception 'capacity_exceeded' using errcode = 'P0001';
    end if;
  end if;
  update public.playroom_visits set
    expected_end_at = coalesce(expected_end_at, now()) + make_interval(mins => p_minutes),
    extra_minutes = greatest(0, extra_minutes + p_minutes)
  where id = p_visit;
  perform app.audit(v.business_id, 'playroom.time_adjusted', 'playroom_visit', p_visit::text, jsonb_build_object('minutes', p_minutes), p_reason);
  perform app.signal(v.business_id, 'occupancy', p_visit::text);
end $$;

create or replace function public.reception_checkout(p_visit uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.playroom_visits; mins int; over_mins int;
begin
  select * into v from public.playroom_visits where id = p_visit for update;
  if not found or v.status <> 'active' then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not app.has_perm(v.business_id, 'reception.operate') then raise exception 'forbidden' using errcode = '42501'; end if;
  mins := ceil(extract(epoch from (now() - v.checked_in_at)) / 60)::int;
  over_mins := case when v.expected_end_at is not null then greatest(0, ceil(extract(epoch from (now() - v.expected_end_at)) / 60)::int) else 0 end;
  update public.playroom_visits set status = 'finished', checked_out_at = now() where id = p_visit;
  if v.reservation_id is not null then
    update public.reservations set status = 'completed' where id = v.reservation_id and status in ('checked_in','in_progress');
    insert into public.reservation_status_history(reservation_id, from_status, to_status, actor_user_id)
      select v.reservation_id, 'checked_in', 'completed', auth.uid();
  end if;
  perform app.audit(v.business_id, 'playroom.checkout', 'playroom_visit', p_visit::text, jsonb_build_object('minutes', mins, 'over_minutes', over_mins), null);
  perform app.signal(v.business_id, 'occupancy', p_visit::text);
  return jsonb_build_object('ok', true, 'minutes', mins, 'over_minutes', over_mins);
end $$;

grant execute on function public.booking_quote(uuid, timestamptz, int, int, int), public.booking_day_slots(uuid, text, date, int),
  public.booking_month(uuid, text, date, int), public.playroom_live_status(uuid),
  public.create_reservation(uuid, text, timestamptz, int, int, int, jsonb, text, boolean, text, text, boolean),
  public.reservation_public_status(uuid, text, text), public.reservation_mark_whatsapp_opened(uuid, text, text)
  to anon, authenticated;
revoke execute on function public.staff_reservation_transition(uuid, text, text),
  public.staff_reservation_reschedule(uuid, timestamptz, int, int, int, text), public.expire_reservation_holds(),
  public.staff_create_block(uuid, uuid, timestamptz, timestamptz, text, int, text), public.staff_delete_block(uuid),
  public.reception_walk_in(uuid, text, int, int, int, text), public.reception_extend_visit(uuid, int, text),
  public.reception_checkout(uuid) from public, anon;
grant execute on function public.staff_reservation_transition(uuid, text, text),
  public.staff_reservation_reschedule(uuid, timestamptz, int, int, int, text),
  public.staff_create_block(uuid, uuid, timestamptz, timestamptz, text, int, text), public.staff_delete_block(uuid),
  public.reception_walk_in(uuid, text, int, int, int, text), public.reception_extend_visit(uuid, int, text),
  public.reception_checkout(uuid) to authenticated;
grant execute on function public.expire_reservation_holds() to service_role;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.bookable_resources enable row level security;
alter table public.business_hours enable row level security;
alter table public.special_hours enable row level security;
alter table public.booking_types enable row level security;
alter table public.booking_rates enable row level security;
alter table public.availability_blocks enable row level security;
alter table public.customers enable row level security;
alter table public.customer_consents enable row level security;
alter table public.reservations enable row level security;
alter table public.reservation_status_history enable row level security;
alter table public.playroom_visits enable row level security;
alter table public.incidents enable row level security;

create policy resources_read on public.bookable_resources for select to anon, authenticated using (active or app.is_staff(business_id));
create policy hours_read on public.business_hours for select to anon, authenticated using (true);
create policy special_hours_read on public.special_hours for select to anon, authenticated using (true);
create policy booking_types_read on public.booking_types for select to anon, authenticated using ((active and public) or app.is_staff(business_id));
create policy booking_rates_read on public.booking_rates for select to anon, authenticated
  using (active or exists (select 1 from public.booking_types bt where bt.id = booking_type_id and app.is_staff(bt.business_id)));
grant select on public.bookable_resources, public.business_hours, public.special_hours, public.booking_types, public.booking_rates to anon, authenticated;

create policy resources_manage on public.bookable_resources for all to authenticated
  using (app.has_perm(business_id, 'settings.manage')) with check (app.has_perm(business_id, 'settings.manage'));
create policy hours_manage on public.business_hours for all to authenticated
  using (app.has_perm(business_id, 'settings.manage')) with check (app.has_perm(business_id, 'settings.manage'));
create policy special_hours_manage on public.special_hours for all to authenticated
  using (app.has_perm(business_id, 'reservations.manage')) with check (app.has_perm(business_id, 'reservations.manage'));
create policy booking_types_manage on public.booking_types for all to authenticated
  using (app.has_perm(business_id, 'settings.manage')) with check (app.has_perm(business_id, 'settings.manage'));
create policy booking_rates_manage on public.booking_rates for all to authenticated
  using (exists (select 1 from public.booking_types bt where bt.id = booking_type_id and app.has_perm(bt.business_id, 'settings.manage')))
  with check (exists (select 1 from public.booking_types bt where bt.id = booking_type_id and app.has_perm(bt.business_id, 'settings.manage')));
grant insert, update, delete on public.bookable_resources, public.business_hours, public.special_hours, public.booking_types, public.booking_rates to authenticated;

create policy blocks_staff on public.availability_blocks for select to authenticated using (app.is_staff(business_id));
grant select on public.availability_blocks to authenticated;

-- Customer & reservation data: staff only, never public.
create policy customers_staff on public.customers for select to authenticated
  using (app.has_perm(business_id, 'customers.view') or app.has_perm(business_id, 'reservations.view'));
create policy customers_manage on public.customers for update to authenticated
  using (app.has_perm(business_id, 'customers.manage')) with check (app.has_perm(business_id, 'customers.manage'));
grant select, update (full_name, phone, phone_normalized, email, admin_notes, marketing_consent) on public.customers to authenticated;
create policy consents_staff on public.customer_consents for select to authenticated
  using (exists (select 1 from public.customers c where c.id = customer_id and app.has_perm(c.business_id, 'customers.view')));
grant select on public.customer_consents to authenticated;

create policy reservations_staff on public.reservations for select to authenticated
  using (app.has_perm(business_id, 'reservations.view') or app.has_perm(business_id, 'reception.operate'));
create policy reservation_history_staff on public.reservation_status_history for select to authenticated
  using (exists (select 1 from public.reservations r where r.id = reservation_id and app.has_perm(r.business_id, 'reservations.view')));
create policy visits_staff on public.playroom_visits for select to authenticated
  using (app.has_perm(business_id, 'reception.operate') or app.has_perm(business_id, 'reservations.view'));
create policy incidents_staff on public.incidents for select to authenticated using (app.is_staff(business_id));
create policy incidents_create on public.incidents for insert to authenticated with check (app.is_staff(business_id) and created_by = auth.uid());
grant select on public.reservations, public.reservation_status_history, public.playroom_visits, public.incidents to authenticated;
grant insert on public.incidents to authenticated;

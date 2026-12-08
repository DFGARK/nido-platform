-- ============================================================================
-- NIDO — 0005 Birthdays & private events (packages, extras, inquiries/quotes,
-- payments, tasks, resource blocking) and public activities/workshops.
-- ============================================================================

create table public.event_packages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  slug text not null check (slug ~ '^[a-z0-9-]{2,60}$'),
  name jsonb not null check (app.valid_i18n(name)),
  description jsonb not null default '{}'::jsonb check (app.valid_i18n(description, false)),
  base_price_cents bigint check (base_price_cents >= 0), -- null => "solicitar cotización"
  deposit_bps int check (deposit_bps between 0 and 10000),
  duration_minutes int not null default 180 check (duration_minutes between 30 and 720),
  guests_included int check (guests_included >= 0),
  children_included int check (children_included >= 0),
  adults_included int check (adults_included >= 0),
  extra_child_cents bigint check (extra_child_cents >= 0),
  extra_adult_cents bigint check (extra_adult_cents >= 0),
  includes jsonb not null default '[]'::jsonb, -- [{"es": "...", "en": "..."}]
  restrictions jsonb not null default '{}'::jsonb check (app.valid_i18n(restrictions, false)),
  blocks_scope text not null default 'party_room' check (blocks_scope in ('venue','playroom','party_room','custom')),
  blocks_resource_keys text[] not null default '{}',
  image_id uuid references public.media_assets(id) on delete set null,
  sort_order int not null default 0,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, slug)
);
create trigger t_event_packages_touch before update on public.event_packages for each row execute function app.touch_updated_at();

create table public.event_extras (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  name jsonb not null check (app.valid_i18n(name)),
  description jsonb not null default '{}'::jsonb check (app.valid_i18n(description, false)),
  price_cents bigint check (price_cents >= 0),
  pricing text not null default 'flat' check (pricing in ('flat','per_child','per_guest')),
  active boolean not null default true,
  sort_order int not null default 0,
  is_demo boolean not null default false
);

-- An inquiry is the life-cycle record of a private event (request -> quote -> booking).
create table public.event_inquiries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  code text not null,
  customer_id uuid references public.customers(id) on delete set null,
  package_id uuid references public.event_packages(id) on delete set null,
  status text not null default 'received' check (status in
    ('received','in_review','quote_sent','awaiting_deposit','confirmed','in_preparation','done','cancelled')),
  event_date date not null,
  start_time time not null,
  duration_minutes int not null check (duration_minutes between 30 and 720),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  guests int not null check (guests between 1 and 500),
  children int not null check (children between 0 and 500),
  adults int not null check (adults between 0 and 500),
  decoration_notes text check (length(decoration_notes) <= 600),
  notes text check (length(notes) <= 1000),
  contact_name text not null check (length(contact_name) between 2 and 120),
  contact_phone text not null check (contact_phone ~ '^\+?[0-9 ()-]{7,20}$'),
  contact_email text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  estimate_cents bigint check (estimate_cents >= 0),
  quoted_total_cents bigint check (quoted_total_cents >= 0),
  deposit_required_cents bigint check (deposit_required_cents >= 0),
  paid_cents bigint not null default 0 check (paid_cents >= 0),
  blocks_resource_keys text[] not null default '{}',
  assigned_staff_id uuid references public.staff_members(id) on delete set null,
  internal_notes text check (length(internal_notes) <= 4000),
  cancel_reason text,
  idempotency_key text unique,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, code),
  check (starts_at < ends_at)
);
create index event_inquiries_business_date on public.event_inquiries(business_id, event_date);
create trigger t_event_inquiries_touch before update on public.event_inquiries for each row execute function app.touch_updated_at();

alter table public.availability_blocks
  add constraint availability_blocks_event_fk foreign key (event_booking_id) references public.event_inquiries(id) on delete restrict;

create table public.event_quote_items (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.event_inquiries(id) on delete cascade,
  extra_id uuid references public.event_extras(id) on delete set null,
  kind text not null check (kind in ('package','extra','extra_children','extra_adults','custom','discount')),
  label jsonb not null,
  quantity int not null default 1 check (quantity between 1 and 1000),
  unit_cents bigint not null,
  total_cents bigint not null
);

create table public.event_payments (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.event_inquiries(id) on delete restrict,
  kind text not null check (kind in ('deposit','balance','refund','void')),
  amount_cents bigint not null check (amount_cents <> 0),
  method text not null,
  reference text,
  note text,
  voids_payment_id uuid references public.event_payments(id),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create trigger event_payments_append_only before update or delete on public.event_payments
  for each row execute function app.forbid_mutation();

create table public.event_tasks (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.event_inquiries(id) on delete cascade,
  title text not null check (length(title) between 2 and 200),
  due_at timestamptz,
  assigned_staff_id uuid references public.staff_members(id) on delete set null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.event_inquiry_history (
  id bigint generated always as identity primary key,
  inquiry_id uuid not null references public.event_inquiries(id) on delete restrict,
  from_status text, to_status text not null, reason text, actor_user_id uuid,
  created_at timestamptz not null default now()
);

-- Public activities / workshops ---------------------------------------------
create table public.public_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  slug text not null check (slug ~ '^[a-z0-9-]{2,80}$'),
  title jsonb not null check (app.valid_i18n(title)),
  description jsonb not null default '{}'::jsonb check (app.valid_i18n(description, false)),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  price_cents bigint check (price_cents >= 0),
  capacity int check (capacity > 0),
  image_id uuid references public.media_assets(id) on delete set null,
  status text not null default 'draft' check (status in ('draft','published','cancelled')),
  blocks_playroom boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, slug),
  check (starts_at < ends_at)
);
create trigger t_public_events_touch before update on public.public_events for each row execute function app.touch_updated_at();

create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  public_event_id uuid not null references public.public_events(id) on delete restrict,
  code text not null unique,
  contact_name text not null check (length(contact_name) between 2 and 120),
  contact_phone text not null check (contact_phone ~ '^\+?[0-9 ()-]{7,20}$'),
  spots int not null check (spots between 1 and 20),
  status text not null default 'pending' check (status in ('pending','confirmed','cancelled','attended')),
  notes text check (length(notes) <= 300),
  idempotency_key text unique,
  created_at timestamptz not null default now()
);
create index event_registrations_event on public.event_registrations(public_event_id, status);

-- ---------------------------------------------------------------------------
-- Quote engine (server-side)
-- p_extras: [{"extra_id": uuid, "quantity": int}]
-- ---------------------------------------------------------------------------
create or replace function public.event_quote(p_business uuid, p_package uuid, p_children int, p_adults int, p_extras jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare pk public.event_packages; ex record; it jsonb; lines jsonb := '[]'::jsonb; total bigint := 0; unknown boolean := false;
  extra_c int; extra_a int; q int; amt bigint;
begin
  if p_package is not null then
    select * into pk from public.event_packages where id = p_package and business_id = p_business and status = 'published';
    if not found then raise exception 'package_not_found' using errcode = 'P0002'; end if;
    if pk.base_price_cents is null then unknown := true;
    else
      lines := lines || jsonb_build_object('kind','package','label', pk.name, 'quantity', 1, 'unit_cents', pk.base_price_cents, 'total_cents', pk.base_price_cents);
      total := total + pk.base_price_cents;
      extra_c := greatest(0, p_children - coalesce(pk.children_included, p_children));
      extra_a := greatest(0, p_adults - coalesce(pk.adults_included, p_adults));
      if extra_c > 0 then
        if pk.extra_child_cents is null then unknown := true; else
          lines := lines || jsonb_build_object('kind','extra_children','label', jsonb_build_object('es','Niños adicionales','en','Additional children'),
            'quantity', extra_c, 'unit_cents', pk.extra_child_cents, 'total_cents', extra_c * pk.extra_child_cents);
          total := total + extra_c * pk.extra_child_cents; end if;
      end if;
      if extra_a > 0 then
        if pk.extra_adult_cents is null then unknown := true; else
          lines := lines || jsonb_build_object('kind','extra_adults','label', jsonb_build_object('es','Adultos adicionales','en','Additional adults'),
            'quantity', extra_a, 'unit_cents', pk.extra_adult_cents, 'total_cents', extra_a * pk.extra_adult_cents);
          total := total + extra_a * pk.extra_adult_cents; end if;
      end if;
    end if;
  else
    unknown := true;
  end if;
  for it in select * from jsonb_array_elements(coalesce(p_extras, '[]'::jsonb)) loop
    select * into ex from public.event_extras where id = (it ->> 'extra_id')::uuid and business_id = p_business and active;
    if not found then raise exception 'extra_not_found' using errcode = 'P0002'; end if;
    q := case ex.pricing when 'per_child' then p_children when 'per_guest' then p_children + p_adults
         else greatest(1, least(coalesce((it ->> 'quantity')::int, 1), 50)) end;
    if ex.price_cents is null then unknown := true;
    else
      amt := ex.price_cents * q;
      lines := lines || jsonb_build_object('kind','extra','extra_id', ex.id, 'label', ex.name, 'quantity', q, 'unit_cents', ex.price_cents, 'total_cents', amt);
      total := total + amt;
    end if;
  end loop;
  return jsonb_build_object('lines', lines, 'total_cents', case when unknown then null else total end,
    'partial_total_cents', total, 'requires_quote', unknown,
    'deposit_cents', case when not unknown and pk.deposit_bps is not null then round(total * pk.deposit_bps / 10000.0)::bigint end,
    'currency', 'GTQ');
end $$;

-- Public inquiry (cotización). Not a confirmed booking.
create or replace function public.create_event_inquiry(p_business uuid, p_package uuid, p_date date, p_start time, p_children int, p_adults int,
  p_extras jsonb, p_decoration text, p_notes text, p_contact jsonb, p_accept_policies boolean, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare prev jsonb; tz text; s timestamptz; e timestamptz; dur int; q jsonb; iid uuid; code text; cust uuid; pk public.event_packages; res jsonb;
  cname text := trim(coalesce(p_contact ->> 'name', '')); cphone text := trim(coalesce(p_contact ->> 'phone', ''));
  cemail text := nullif(trim(coalesce(p_contact ->> 'email', '')), ''); it jsonb; is_demo boolean;
begin
  if p_idempotency_key is null or length(p_idempotency_key) < 16 then raise exception 'invalid_idempotency_key' using errcode = '22023'; end if;
  select response into prev from public.idempotency_keys where key = p_idempotency_key;
  if found then return prev || jsonb_build_object('replayed', true); end if;
  if not app.flag_enabled(p_business, 'events') then raise exception 'events_disabled' using errcode = 'P0001'; end if;
  if not coalesce(p_accept_policies, false) then raise exception 'policies_not_accepted' using errcode = 'P0001'; end if;
  if length(cname) < 2 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if cphone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'invalid_phone' using errcode = '22023'; end if;
  if cemail is not null and cemail !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email' using errcode = '22023'; end if;
  if p_children < 0 or p_adults < 0 or p_children + p_adults < 1 or p_children + p_adults > 500 then raise exception 'invalid_guests' using errcode = '22023'; end if;
  if not app.rate_limit('inq:' || app.normalize_phone(cphone), 3, interval '1 hour') then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  select timezone, b.is_demo into tz, is_demo from public.businesses b where id = p_business;
  if p_date < (now() at time zone tz)::date + 1 then raise exception 'date_in_past' using errcode = 'P0001'; end if;
  if p_package is not null then select * into pk from public.event_packages where id = p_package and business_id = p_business and status = 'published'; end if;
  dur := coalesce(pk.duration_minutes, 180);
  s := (p_date + p_start) at time zone tz; e := s + make_interval(mins => dur);
  q := public.event_quote(p_business, p_package, p_children, p_adults, p_extras);
  cust := app.upsert_customer(p_business, cname, cphone, cemail, is_demo);
  insert into public.customer_consents(customer_id, kind, granted, version) values (cust, 'policies', true, 'v1');
  code := app.next_code(p_business, 'event', 'EVT-');
  insert into public.event_inquiries(business_id, code, customer_id, package_id, event_date, start_time, duration_minutes, starts_at, ends_at,
    guests, children, adults, decoration_notes, notes, contact_name, contact_phone, contact_email, estimate_cents,
    blocks_resource_keys, idempotency_key, is_demo)
  values (p_business, code, cust, p_package, p_date, p_start, dur, s, e, p_children + p_adults, p_children, p_adults,
    left(nullif(trim(coalesce(p_decoration, '')), ''), 600), left(nullif(trim(coalesce(p_notes, '')), ''), 1000),
    cname, cphone, cemail, (q ->> 'total_cents')::bigint,
    coalesce(case pk.blocks_scope when 'venue' then '{playroom,party_room,cafe}'::text[] when 'playroom' then '{playroom}'::text[]
      when 'party_room' then '{party_room}'::text[] else pk.blocks_resource_keys end, '{party_room}'), p_idempotency_key, is_demo)
  returning id into iid;
  for it in select * from jsonb_array_elements(q -> 'lines') loop
    insert into public.event_quote_items(inquiry_id, extra_id, kind, label, quantity, unit_cents, total_cents)
    values (iid, nullif(it ->> 'extra_id', '')::uuid, it ->> 'kind', it -> 'label', (it ->> 'quantity')::int, (it ->> 'unit_cents')::bigint, (it ->> 'total_cents')::bigint);
  end loop;
  insert into public.event_inquiry_history(inquiry_id, to_status) values (iid, 'received');
  res := jsonb_build_object('ok', true, 'inquiry_id', iid, 'code', code, 'estimate', q, 'starts_at', s, 'ends_at', e);
  insert into public.idempotency_keys(key, scope, business_id, response) values (p_idempotency_key, 'event_inquiry', p_business, res);
  perform app.audit(p_business, 'event_inquiry.created', 'event_inquiry', iid::text, jsonb_build_object('code', code), null);
  perform app.notify(p_business, 'event_inquiry_new', 'Nueva solicitud de evento ' || code, cname || ' · ' || p_date::text,
    '/admin/birthdays', 'admin', 'event_inquiry', iid::text);
  perform app.signal(p_business, 'events', iid::text);
  return res;
end $$;

-- Conflicts for confirming an event: reservations / other events overlapping the blocked resources.
create or replace function public.event_conflicts(p_inquiry uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i public.event_inquiries;
begin
  select * into i from public.event_inquiries where id = p_inquiry;
  if not found then return null; end if;
  if not app.has_perm(i.business_id, 'events.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'reservations', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'code', r.code, 'status', r.status, 'start_at', r.start_at, 'end_at', r.end_at, 'contact_name', r.contact_name))
      from public.reservations r join public.bookable_resources br on br.id = r.resource_id
      where r.business_id = i.business_id and br.key = any(i.blocks_resource_keys)
        and r.start_at < i.ends_at and r.end_at > i.starts_at
        and (r.status = 'confirmed' or (r.status = 'pending' and r.hold_expires_at > now()))), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'code', o.code, 'status', o.status))
      from public.event_inquiries o where o.business_id = i.business_id and o.id <> i.id
        and o.status in ('confirmed','in_preparation') and o.starts_at < i.ends_at and o.ends_at > i.starts_at
        and o.blocks_resource_keys && i.blocks_resource_keys), '[]'::jsonb));
end $$;

create or replace function app.event_transition_allowed(p_from text, p_to text) returns boolean
language sql immutable as $$
  select (p_from, p_to) in (
    ('received','in_review'), ('received','quote_sent'), ('received','cancelled'),
    ('in_review','quote_sent'), ('in_review','cancelled'),
    ('quote_sent','awaiting_deposit'), ('quote_sent','confirmed'), ('quote_sent','cancelled'), ('quote_sent','in_review'),
    ('awaiting_deposit','confirmed'), ('awaiting_deposit','cancelled'),
    ('confirmed','in_preparation'), ('confirmed','cancelled'), ('confirmed','done'),
    ('in_preparation','done'), ('in_preparation','cancelled'))
$$;

create or replace function public.staff_event_transition(p_inquiry uuid, p_to text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.event_inquiries; c jsonb; k text; rid uuid;
begin
  select * into i from public.event_inquiries where id = p_inquiry for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(i.business_id, 'events.manage');
  if not app.event_transition_allowed(i.status, p_to) then
    raise exception 'invalid_transition' using errcode = 'P0001', detail = i.status || '->' || p_to;
  end if;
  if p_to = 'cancelled' and coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  if p_to = 'confirmed' then
    for k in select unnest(i.blocks_resource_keys) loop
      select id into rid from public.bookable_resources where business_id = i.business_id and key = k;
      if rid is not null then perform app.lock_resource(rid); end if;
    end loop;
    c := public.event_conflicts(p_inquiry);
    if jsonb_array_length(c -> 'reservations') > 0 or jsonb_array_length(c -> 'events') > 0 then
      raise exception 'event_conflict' using errcode = 'P0001', detail = c::text;
    end if;
    insert into public.availability_blocks(business_id, resource_id, starts_at, ends_at, kind, reason, event_booking_id, created_by)
      select i.business_id, br.id, i.starts_at, i.ends_at, 'private_event', i.code, i.id, auth.uid()
      from public.bookable_resources br where br.business_id = i.business_id and br.key = any(i.blocks_resource_keys);
  end if;
  if p_to = 'cancelled' then
    delete from public.availability_blocks where event_booking_id = i.id;
  end if;
  update public.event_inquiries set status = p_to, cancel_reason = case when p_to = 'cancelled' then p_reason else cancel_reason end where id = i.id;
  insert into public.event_inquiry_history(inquiry_id, from_status, to_status, reason, actor_user_id) values (i.id, i.status, p_to, p_reason, auth.uid());
  perform app.audit(i.business_id, 'event.' || p_to, 'event_inquiry', i.id::text, jsonb_build_object('from', i.status, 'to', p_to, 'code', i.code), p_reason);
  perform app.signal(i.business_id, 'events', i.id::text);
  perform app.signal(i.business_id, 'reservations', null);
  return jsonb_build_object('ok', true, 'status', p_to);
end $$;

create or replace function public.staff_event_payment(p_inquiry uuid, p_kind text, p_amount_cents bigint, p_method text,
  p_reference text default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.event_inquiries; signed bigint; newpaid bigint;
begin
  select * into i from public.event_inquiries where id = p_inquiry for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not (app.has_perm(i.business_id, 'events.manage') and app.has_perm(i.business_id, 'payments.register')) then
    raise exception 'forbidden' using errcode = '42501'; end if;
  if p_kind not in ('deposit','balance','refund') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  if p_amount_cents <= 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if i.status = 'cancelled' and p_kind <> 'refund' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  signed := case when p_kind = 'refund' then -p_amount_cents else p_amount_cents end;
  newpaid := i.paid_cents + signed;
  if newpaid < 0 then raise exception 'refund_exceeds_paid' using errcode = 'P0001'; end if;
  if p_kind = 'refund' and coalesce(trim(p_note), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  insert into public.event_payments(inquiry_id, kind, amount_cents, method, reference, note, created_by)
    values (i.id, p_kind, signed, p_method, p_reference, p_note, auth.uid());
  update public.event_inquiries set paid_cents = newpaid where id = i.id;
  perform app.audit(i.business_id, 'event.payment_' || p_kind, 'event_inquiry', i.id::text,
    jsonb_build_object('amount_cents', signed, 'method', p_method, 'paid_cents', newpaid), p_note);
  perform app.signal(i.business_id, 'events', i.id::text);
  return jsonb_build_object('ok', true, 'paid_cents', newpaid);
end $$;

-- Public registration to a workshop (capacity-safe)
create or replace function public.register_public_event(p_event uuid, p_name text, p_phone text, p_spots int, p_notes text, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare ev public.public_events; prev jsonb; taken int; rid uuid; code text; res jsonb;
begin
  select response into prev from public.idempotency_keys where key = p_idempotency_key;
  if found then return prev || jsonb_build_object('replayed', true); end if;
  select * into ev from public.public_events where id = p_event and status = 'published' for update;
  if not found or ev.ends_at < now() then raise exception 'event_not_available' using errcode = 'P0001'; end if;
  if not app.flag_enabled(ev.business_id, 'workshops') then raise exception 'workshops_disabled' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if coalesce(p_phone, '') !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'invalid_phone' using errcode = '22023'; end if;
  if p_spots < 1 or p_spots > 20 then raise exception 'invalid_spots' using errcode = '22023'; end if;
  if not app.rate_limit('reg:' || app.normalize_phone(p_phone), 4, interval '1 hour') then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  select coalesce(sum(spots), 0) into taken from public.event_registrations where public_event_id = ev.id and status in ('pending','confirmed','attended');
  if ev.capacity is not null and taken + p_spots > ev.capacity then raise exception 'capacity_exceeded' using errcode = 'P0001'; end if;
  code := app.next_code(ev.business_id, 'registration', 'TLR-');
  insert into public.event_registrations(public_event_id, code, contact_name, contact_phone, spots, notes, idempotency_key)
    values (ev.id, code, trim(p_name), trim(p_phone), p_spots, left(p_notes, 300), p_idempotency_key) returning id into rid;
  res := jsonb_build_object('ok', true, 'code', code, 'registration_id', rid);
  insert into public.idempotency_keys(key, scope, business_id, response) values (p_idempotency_key, 'registration', ev.business_id, res);
  perform app.notify(ev.business_id, 'registration_new', 'Inscripción ' || code, (ev.title ->> 'es'), '/admin/events', 'admin', 'public_event', ev.id::text);
  return res;
end $$;

-- Public listing of upcoming events with remaining spots (completed/expired are excluded automatically).
create or replace function public.upcoming_public_events(p_business uuid, p_limit int default 6) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x ->> 'starts_at'), '[]'::jsonb) from (
    select jsonb_build_object('id', e.id, 'slug', e.slug, 'title', e.title, 'description', e.description,
      'starts_at', e.starts_at, 'ends_at', e.ends_at, 'price_cents', e.price_cents, 'is_demo', e.is_demo,
      'image_url', (select m.url from public.media_assets m where m.id = e.image_id),
      'remaining', case when e.capacity is null then null else greatest(0, e.capacity - coalesce((select sum(spots) from public.event_registrations r
        where r.public_event_id = e.id and r.status in ('pending','confirmed','attended')), 0)) end) as x
    from public.public_events e
    where e.business_id = p_business and e.status = 'published' and e.ends_at > now() and app.flag_enabled(p_business, 'workshops')
    order by e.starts_at limit greatest(1, least(p_limit, 50))) t
$$;

grant execute on function public.event_quote(uuid, uuid, int, int, jsonb),
  public.create_event_inquiry(uuid, uuid, date, time, int, int, jsonb, text, text, jsonb, boolean, text),
  public.register_public_event(uuid, text, text, int, text, text), public.upcoming_public_events(uuid, int) to anon, authenticated;
revoke execute on function public.event_conflicts(uuid), public.staff_event_transition(uuid, text, text),
  public.staff_event_payment(uuid, text, bigint, text, text, text) from public, anon;
grant execute on function public.event_conflicts(uuid), public.staff_event_transition(uuid, text, text),
  public.staff_event_payment(uuid, text, bigint, text, text, text) to authenticated;

-- RLS
alter table public.event_packages enable row level security;
alter table public.event_extras enable row level security;
alter table public.event_inquiries enable row level security;
alter table public.event_quote_items enable row level security;
alter table public.event_payments enable row level security;
alter table public.event_tasks enable row level security;
alter table public.event_inquiry_history enable row level security;
alter table public.public_events enable row level security;
alter table public.event_registrations enable row level security;

create policy packages_read on public.event_packages for select to anon, authenticated using (status = 'published' or app.is_staff(business_id));
create policy extras_read on public.event_extras for select to anon, authenticated using (active or app.is_staff(business_id));
create policy public_events_read on public.public_events for select to anon, authenticated using (status = 'published' or app.is_staff(business_id));
grant select on public.event_packages, public.event_extras, public.public_events to anon, authenticated;

create policy packages_manage on public.event_packages for all to authenticated
  using (app.has_perm(business_id, 'events.manage')) with check (app.has_perm(business_id, 'events.manage'));
create policy extras_manage on public.event_extras for all to authenticated
  using (app.has_perm(business_id, 'events.manage')) with check (app.has_perm(business_id, 'events.manage'));
create policy public_events_manage on public.public_events for all to authenticated
  using (app.has_perm(business_id, 'events.manage') or app.has_perm(business_id, 'content.manage'))
  with check (app.has_perm(business_id, 'events.manage') or app.has_perm(business_id, 'content.manage'));
grant insert, update, delete on public.event_packages, public.event_extras, public.public_events to authenticated;

create policy inquiries_staff on public.event_inquiries for select to authenticated using (app.has_perm(business_id, 'events.manage'));
create policy inquiries_update on public.event_inquiries for update to authenticated
  using (app.has_perm(business_id, 'events.manage')) with check (app.has_perm(business_id, 'events.manage'));
grant select, update (internal_notes, assigned_staff_id, quoted_total_cents, deposit_required_cents, decoration_notes, notes,
  guests, children, adults) on public.event_inquiries to authenticated;
create policy quote_items_staff on public.event_quote_items for all to authenticated
  using (exists (select 1 from public.event_inquiries i where i.id = inquiry_id and app.has_perm(i.business_id, 'events.manage')))
  with check (exists (select 1 from public.event_inquiries i where i.id = inquiry_id and app.has_perm(i.business_id, 'events.manage')));
create policy event_payments_staff on public.event_payments for select to authenticated
  using (exists (select 1 from public.event_inquiries i where i.id = inquiry_id and app.has_perm(i.business_id, 'events.manage')));
create policy event_tasks_staff on public.event_tasks for all to authenticated
  using (exists (select 1 from public.event_inquiries i where i.id = inquiry_id and app.has_perm(i.business_id, 'events.manage')))
  with check (exists (select 1 from public.event_inquiries i where i.id = inquiry_id and app.has_perm(i.business_id, 'events.manage')));
create policy event_history_staff on public.event_inquiry_history for select to authenticated
  using (exists (select 1 from public.event_inquiries i where i.id = inquiry_id and app.has_perm(i.business_id, 'events.manage')));
create policy registrations_staff on public.event_registrations for all to authenticated
  using (exists (select 1 from public.public_events e where e.id = public_event_id and app.has_perm(e.business_id, 'events.manage')))
  with check (exists (select 1 from public.public_events e where e.id = public_event_id and app.has_perm(e.business_id, 'events.manage')));
grant select, insert, update, delete on public.event_quote_items, public.event_tasks to authenticated;
grant select on public.event_payments, public.event_inquiry_history to authenticated;
grant select, update (status) on public.event_registrations to authenticated;

-- ============================================================================
-- NIDO — 0001 Foundation: organization, staff, roles, permissions, settings,
-- feature flags, audit log, notifications, idempotency.
--
-- Conventions
--   * Every business entity carries business_id (multi-location ready via location_id).
--   * Money is stored as bigint cents (GTQ). Never floats.
--   * Timestamps are timestamptz (UTC); UI converts to America/Guatemala.
--   * RLS is enabled on every table. Public (anon) writes happen only through
--     narrowly scoped SECURITY DEFINER functions with fixed search_path.
-- ============================================================================

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function app.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Organization ---------------------------------------------------------------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (length(name) between 1 and 120),
  timezone text not null default 'America/Guatemala',
  currency text not null default 'GTQ' check (currency ~ '^[A-Z]{3}$'),
  default_locale text not null default 'es' check (default_locale in ('es','en')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  slug text not null check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null,
  is_primary boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, slug)
);
create unique index locations_one_primary on public.locations(business_id) where is_primary;

-- Staff, roles, permissions --------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  preferred_locale text not null default 'es' check (preferred_locale in ('es','en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.permissions (
  key text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  module text not null,
  description text not null
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  key text not null check (key ~ '^[a-z_]{2,40}$'),
  name text not null,
  is_system boolean not null default false,
  is_owner boolean not null default false,
  created_at timestamptz not null default now(),
  unique (business_id, key)
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key (role_id, permission_key)
);

create table public.staff_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  location_id uuid references public.locations(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  display_name text not null check (length(display_name) between 1 and 80),
  active boolean not null default true,
  mfa_required boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  unique (business_id, user_id)
);
create index staff_members_user on public.staff_members(user_id) where active;

create table public.staff_roles (
  staff_member_id uuid not null references public.staff_members(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete restrict,
  assigned_at timestamptz not null default now(),
  assigned_by uuid references auth.users(id),
  primary key (staff_member_id, role_id)
);

-- Settings & feature flags ---------------------------------------------------
-- One row per settings group (business, operation, finance, appearance, ...).
-- Values are validated by the application (Zod) before being written.
create table public.business_settings (
  business_id uuid not null references public.businesses(id) on delete restrict,
  key text not null check (key ~ '^[a-z_]{2,40}$'),
  value jsonb not null default '{}'::jsonb,
  is_public boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  primary key (business_id, key)
);

create table public.feature_flags (
  business_id uuid not null references public.businesses(id) on delete restrict,
  key text not null check (key ~ '^[a-z_]{2,40}$'),
  enabled boolean not null default false,
  description text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  primary key (business_id, key)
);

-- Audit log (append-only) ----------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  business_id uuid references public.businesses(id) on delete restrict,
  actor_user_id uuid,
  actor_label text,
  action text not null,
  entity_type text not null,
  entity_id text,
  changes jsonb,
  reason text,
  created_at timestamptz not null default now()
);
create index audit_logs_business_time on public.audit_logs(business_id, created_at desc);
create index audit_logs_entity on public.audit_logs(entity_type, entity_id);

create or replace function app.forbid_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'append_only_table' using errcode = 'P0001',
    detail = format('%s rows cannot be %s', tg_table_name, lower(tg_op));
end $$;
create trigger audit_logs_append_only before update or delete on public.audit_logs
  for each row execute function app.forbid_mutation();

-- Notifications ---------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  type text not null,
  title text not null,
  message text not null default '',
  link text,
  target_role_key text,
  target_user_id uuid references auth.users(id),
  entity_type text,
  entity_id text,
  created_at timestamptz not null default now()
);
create index notifications_business_time on public.notifications(business_id, created_at desc);

create table public.notification_reads (
  notification_id uuid not null references public.notifications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, user_id)
);

-- Outbound channels (email / push / WhatsApp API) — prepared, delivery status
-- only changes when a provider confirms it.
create table public.integration_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  channel text not null check (channel in ('email','web_push','whatsapp_api','webhook')),
  payload jsonb not null,
  status text not null default 'queued' check (status in ('queued','disabled','sent','delivered','failed')),
  provider_reference text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Idempotency keys for public writes (orders, reservations, inquiries) --------
create table public.idempotency_keys (
  key text primary key check (length(key) between 16 and 100),
  scope text not null,
  business_id uuid not null references public.businesses(id) on delete restrict,
  response jsonb,
  created_at timestamptz not null default now()
);
create index idempotency_keys_created on public.idempotency_keys(created_at);

-- Rate limiting buckets (used by public SECURITY DEFINER functions) ----------
create table public.rate_limit_hits (
  bucket text not null,
  hit_at timestamptz not null default now()
);
create index rate_limit_hits_bucket_time on public.rate_limit_hits(bucket, hit_at desc);

-- Human-friendly codes (NIDO-000125, O-000042 ...) ---------------------------
create table public.code_counters (
  business_id uuid not null references public.businesses(id) on delete restrict,
  scope text not null,
  last_value bigint not null default 0,
  primary key (business_id, scope)
);

create or replace function app.next_code(p_business uuid, p_scope text, p_prefix text)
returns text language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  insert into public.code_counters(business_id, scope, last_value) values (p_business, p_scope, 1)
  on conflict (business_id, scope) do update set last_value = public.code_counters.last_value + 1
  returning last_value into v;
  return p_prefix || lpad(v::text, 6, '0');
end $$;
revoke all on function app.next_code(uuid, text, text) from public;

-- ---------------------------------------------------------------------------
-- Authorization helpers
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER so policies can consult staff/role tables without granting
-- read access to them; search_path pinned to '' and every name qualified.
create or replace function app.current_staff_id(p_business uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select sm.id from public.staff_members sm
  where sm.business_id = p_business and sm.user_id = auth.uid() and sm.active
$$;

create or replace function app.is_staff(p_business uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_members sm
    where sm.business_id = p_business and sm.user_id = auth.uid() and sm.active)
$$;

create or replace function app.is_owner(p_business uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff_members sm
    join public.staff_roles sr on sr.staff_member_id = sm.id
    join public.roles r on r.id = sr.role_id
    where sm.business_id = p_business and sm.user_id = auth.uid() and sm.active and r.is_owner)
$$;

create or replace function app.has_perm(p_business uuid, p_perm text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff_members sm
    join public.staff_roles sr on sr.staff_member_id = sm.id
    join public.roles r on r.id = sr.role_id
    left join public.role_permissions rp on rp.role_id = r.id and rp.permission_key = p_perm
    where sm.business_id = p_business and sm.user_id = auth.uid() and sm.active
      and (r.is_owner or rp.permission_key is not null))
$$;

create or replace function app.require_perm(p_business uuid, p_perm text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.has_perm(p_business, p_perm) then
    raise exception 'forbidden' using errcode = '42501', detail = p_perm;
  end if;
end $$;

create or replace function app.flag_enabled(p_business uuid, p_flag text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled from public.feature_flags where business_id = p_business and key = p_flag), false)
$$;

create or replace function app.audit(p_business uuid, p_action text, p_entity_type text,
  p_entity_id text, p_changes jsonb default null, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs(business_id, actor_user_id, actor_label, action, entity_type, entity_id, changes, reason)
  values (p_business, auth.uid(),
    coalesce((select display_name from public.staff_members where business_id = p_business and user_id = auth.uid()), case when auth.uid() is null then 'public' else 'system' end),
    p_action, p_entity_type, p_entity_id, p_changes, p_reason);
end $$;

create or replace function app.notify(p_business uuid, p_type text, p_title text, p_message text,
  p_link text, p_role text, p_entity_type text, p_entity_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications(business_id, type, title, message, link, target_role_key, entity_type, entity_id)
  values (p_business, p_type, p_title, p_message, p_link, p_role, p_entity_type, p_entity_id);
  perform pg_notify('nido_events', json_build_object('b', p_business, 't', 'notifications')::text);
end $$;

-- Generic, cheap rate limiter: returns false when the bucket exceeded p_max hits in p_window.
create or replace function app.rate_limit(p_bucket text, p_max int, p_window interval) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtext('rl:' || p_bucket));
  select count(*) into n from public.rate_limit_hits where bucket = p_bucket and hit_at > now() - p_window;
  if n >= p_max then return false; end if;
  insert into public.rate_limit_hits(bucket) values (p_bucket);
  return true;
end $$;

revoke all on function app.audit(uuid, text, text, text, jsonb, text) from public;
revoke all on function app.notify(uuid, text, text, text, text, text, text, text) from public;
revoke all on function app.rate_limit(text, int, interval) from public;
grant execute on function app.is_staff(uuid), app.is_owner(uuid), app.has_perm(uuid, text),
  app.require_perm(uuid, text), app.current_staff_id(uuid), app.flag_enabled(uuid, text)
  to anon, authenticated, service_role;

-- Realtime signal helper: lightweight invalidation event (no row data).
create or replace function app.signal(p_business uuid, p_topic text, p_ref text default null) returns void
language sql security definer set search_path = '' as $$
  select pg_notify('nido_events', json_build_object('b', p_business, 't', p_topic, 'r', p_ref)::text);
$$;
revoke all on function app.signal(uuid, text, text) from public;

-- updated_at triggers
create trigger t_businesses_touch before update on public.businesses for each row execute function app.touch_updated_at();
create trigger t_locations_touch before update on public.locations for each row execute function app.touch_updated_at();
create trigger t_profiles_touch before update on public.profiles for each row execute function app.touch_updated_at();
create trigger t_staff_touch before update on public.staff_members for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.businesses enable row level security;
alter table public.locations enable row level security;
alter table public.profiles enable row level security;
alter table public.permissions enable row level security;
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.staff_members enable row level security;
alter table public.staff_roles enable row level security;
alter table public.business_settings enable row level security;
alter table public.feature_flags enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;
alter table public.integration_events enable row level security;
alter table public.idempotency_keys enable row level security;
alter table public.rate_limit_hits enable row level security;
alter table public.code_counters enable row level security;

grant usage on schema public to anon, authenticated, service_role;

-- Public-safe reads
create policy businesses_read on public.businesses for select to anon, authenticated using (true);
create policy locations_read on public.locations for select to anon, authenticated using (active or app.is_staff(business_id));
create policy settings_public_read on public.business_settings for select to anon, authenticated
  using (is_public or app.has_perm(business_id, 'settings.manage'));
create policy flags_read on public.feature_flags for select to anon, authenticated using (true);
create policy permissions_read on public.permissions for select to authenticated using (true);
grant select on public.businesses, public.locations, public.business_settings, public.feature_flags to anon, authenticated;
grant select on public.permissions to authenticated;

-- Staff management
create policy profiles_self on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_self_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
grant select, update (full_name, preferred_locale) on public.profiles to authenticated;

create policy roles_read on public.roles for select to authenticated using (app.is_staff(business_id));
create policy roles_manage on public.roles for all to authenticated
  using (app.is_owner(business_id)) with check (app.is_owner(business_id) and not is_owner);
create policy role_perms_read on public.role_permissions for select to authenticated
  using (exists (select 1 from public.roles r where r.id = role_id and app.is_staff(r.business_id)));
create policy role_perms_manage on public.role_permissions for all to authenticated
  using (exists (select 1 from public.roles r where r.id = role_id and app.is_owner(r.business_id) and not r.is_owner))
  with check (exists (select 1 from public.roles r where r.id = role_id and app.is_owner(r.business_id) and not r.is_owner));
grant select, insert, update, delete on public.roles, public.role_permissions to authenticated;

create policy staff_read on public.staff_members for select to authenticated
  using (user_id = auth.uid() or app.has_perm(business_id, 'staff.manage'));
create policy staff_manage on public.staff_members for update to authenticated
  using (app.has_perm(business_id, 'staff.manage') and user_id <> auth.uid())
  with check (app.has_perm(business_id, 'staff.manage') and user_id <> auth.uid());
grant select, update (display_name, active, location_id, mfa_required) on public.staff_members to authenticated;

-- Nobody can change their own roles; only owners assign roles, and the owner role
-- can only be granted by an owner.
create policy staff_roles_read on public.staff_roles for select to authenticated
  using (exists (select 1 from public.staff_members sm where sm.id = staff_member_id
    and (sm.user_id = auth.uid() or app.has_perm(sm.business_id, 'staff.manage'))));
create policy staff_roles_manage on public.staff_roles for all to authenticated
  using (exists (select 1 from public.staff_members sm where sm.id = staff_member_id
    and sm.user_id <> auth.uid() and app.is_owner(sm.business_id)))
  with check (exists (select 1 from public.staff_members sm where sm.id = staff_member_id
    and sm.user_id <> auth.uid() and app.is_owner(sm.business_id)));
grant select, insert, delete on public.staff_roles to authenticated;

create policy settings_manage on public.business_settings for all to authenticated
  using (app.has_perm(business_id, 'settings.manage')) with check (app.has_perm(business_id, 'settings.manage'));
create policy flags_manage on public.feature_flags for update to authenticated
  using (app.has_perm(business_id, 'settings.manage')) with check (app.has_perm(business_id, 'settings.manage'));
grant insert, update on public.business_settings to authenticated;
grant update (enabled, updated_at, updated_by) on public.feature_flags to authenticated;

create policy audit_read on public.audit_logs for select to authenticated using (app.has_perm(business_id, 'audit.view'));
grant select on public.audit_logs to authenticated;

create policy notifications_read on public.notifications for select to authenticated
  using (app.is_staff(business_id) and (
    target_user_id = auth.uid()
    or (target_user_id is null and (target_role_key is null or exists (
      select 1 from public.staff_members sm join public.staff_roles sr on sr.staff_member_id = sm.id
      join public.roles r on r.id = sr.role_id
      where sm.business_id = notifications.business_id and sm.user_id = auth.uid() and (r.key = target_role_key or r.is_owner))))));
grant select on public.notifications to authenticated;
create policy notification_reads_own on public.notification_reads for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, delete on public.notification_reads to authenticated;

create policy integration_events_read on public.integration_events for select to authenticated
  using (app.has_perm(business_id, 'settings.manage'));
grant select on public.integration_events to authenticated;
-- idempotency_keys, rate_limit_hits, code_counters: no policies => no direct access.

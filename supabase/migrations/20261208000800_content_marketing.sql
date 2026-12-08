-- ============================================================================
-- NIDO — 0008 Website content (CMS), FAQs, testimonials, gallery, banners,
-- revisions; promotions & coupons; memberships & loyalty (disabled by default).
-- CMS stores structured, plain-text/limited-markdown fields only (no raw HTML
-- or scripts); the app sanitizes and escapes on render.
-- ============================================================================

-- Structured page sections: draft + published payloads per section.
create table public.site_sections (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  page text not null check (page ~ '^[a-z_]{2,30}$'),
  key text not null check (key ~ '^[a-z_]{2,40}$'),
  sort_order int not null default 0,
  visible boolean not null default true,
  draft jsonb not null default '{}'::jsonb,
  published jsonb,
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  unique (business_id, page, key)
);

create table public.content_revisions (
  id bigint generated always as identity primary key,
  section_id uuid not null references public.site_sections(id) on delete cascade,
  payload jsonb not null,
  action text not null check (action in ('publish','unpublish','restore')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.faqs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  category text not null check (category in ('playroom','reservations','cafe','birthdays','safety','payments','cancellations')),
  question jsonb not null check (app.valid_i18n(question)),
  answer jsonb not null check (app.valid_i18n(answer)),
  status text not null default 'draft' check (status in ('draft','published')),
  sort_order int not null default 0,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  author_display text not null check (length(author_display) between 1 and 60),
  body jsonb not null check (app.valid_i18n(body)),
  source text, -- e.g. "Google", "Instagram", "En persona"
  consent_confirmed boolean not null default false,
  status text not null default 'pending' check (status in ('pending','published','hidden')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  check (status <> 'published' or consent_confirmed)
);

create table public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  media_id uuid not null references public.media_assets(id) on delete restrict,
  category text not null check (category in ('facilities','playroom','cafe','food','birthdays','events')),
  caption jsonb not null default '{}'::jsonb check (app.valid_i18n(caption, false)),
  visible boolean not null default true,
  minors_consent boolean not null default false, -- identifiable minors require explicit authorization
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.promotional_banners (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  title jsonb not null check (app.valid_i18n(title)),
  body jsonb not null default '{}'::jsonb check (app.valid_i18n(body, false)),
  link text check (link is null or link ~ '^(/[a-z0-9/_-]*|https://)'),
  starts_at timestamptz, ends_at timestamptz,
  status text not null default 'draft' check (status in ('draft','published')),
  is_demo boolean not null default false
);

-- Promotions (automatic rules) and coupons (code based).
create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  name text not null,
  kind text not null check (kind in ('percent','fixed')),
  value numeric(12,2) not null check (value > 0),
  applies_to text not null default 'order' check (applies_to in ('order','category','product')),
  category_ids uuid[] not null default '{}',
  product_ids uuid[] not null default '{}',
  starts_at timestamptz, ends_at timestamptz,
  max_uses int check (max_uses > 0),
  uses int not null default 0,
  stackable boolean not null default false,
  conditions text,
  status text not null default 'draft' check (status in ('draft','active','paused','ended')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  code text not null check (code ~ '^[A-Z0-9-]{4,30}$'),
  promotion_id uuid references public.promotions(id) on delete restrict,
  max_redemptions int check (max_redemptions > 0),
  per_customer_limit int check (per_customer_limit > 0),
  valid_from timestamptz, valid_until timestamptz,
  active boolean not null default true,
  unique (business_id, code)
);
create table public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete restrict,
  order_id uuid references public.orders(id) on delete restrict,
  customer_id uuid references public.customers(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (coupon_id, order_id)
);

-- Memberships & loyalty: schema ready, flags off by default.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  plan text not null,
  visits_total int check (visits_total > 0),
  visits_used int not null default 0 check (visits_used >= 0),
  valid_from date not null, valid_until date not null,
  status text not null default 'active' check (status in ('active','expired','cancelled')),
  conditions text,
  created_at timestamptz not null default now(),
  check (visits_total is null or visits_used <= visits_total)
);
create table public.membership_transactions (
  id bigint generated always as identity primary key,
  membership_id uuid not null references public.memberships(id) on delete restrict,
  delta int not null, reason text not null, visit_id uuid references public.playroom_visits(id),
  created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create table public.loyalty_accounts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  customer_id uuid not null unique references public.customers(id) on delete restrict,
  points_balance int not null default 0 check (points_balance >= 0)
);
create table public.loyalty_transactions (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.loyalty_accounts(id) on delete restrict,
  delta int not null, reason text not null, order_id uuid references public.orders(id),
  created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create trigger loyalty_tx_append_only before update or delete on public.loyalty_transactions for each row execute function app.forbid_mutation();
create trigger membership_tx_append_only before update or delete on public.membership_transactions for each row execute function app.forbid_mutation();

-- Contact form messages (if enabled)
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  name text not null check (length(name) between 2 and 120),
  phone text, email text,
  message text not null check (length(message) between 5 and 2000),
  status text not null default 'new' check (status in ('new','read','archived')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
create or replace function public.cms_publish_section(p_section uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.site_sections;
begin
  select * into s from public.site_sections where id = p_section for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(s.business_id, 'content.manage');
  update public.site_sections set published = draft, published_at = now(), updated_by = auth.uid() where id = s.id;
  insert into public.content_revisions(section_id, payload, action, created_by) values (s.id, s.draft, 'publish', auth.uid());
  perform app.audit(s.business_id, 'content.published', 'site_section', s.page || '/' || s.key, null, null);
  perform app.signal(s.business_id, 'content', s.id::text);
end $$;

create or replace function public.cms_unpublish_section(p_section uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.site_sections;
begin
  select * into s from public.site_sections where id = p_section for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(s.business_id, 'content.manage');
  insert into public.content_revisions(section_id, payload, action, created_by) values (s.id, coalesce(s.published, '{}'::jsonb), 'unpublish', auth.uid());
  update public.site_sections set published = null, published_at = null, updated_by = auth.uid() where id = s.id;
  perform app.audit(s.business_id, 'content.unpublished', 'site_section', s.page || '/' || s.key, null, null);
  perform app.signal(s.business_id, 'content', s.id::text);
end $$;

create or replace function public.cms_restore_revision(p_revision bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.content_revisions; s public.site_sections;
begin
  select * into r from public.content_revisions where id = p_revision;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  select * into s from public.site_sections where id = r.section_id for update;
  perform app.require_perm(s.business_id, 'content.manage');
  update public.site_sections set draft = r.payload, updated_by = auth.uid() where id = s.id;
  insert into public.content_revisions(section_id, payload, action, created_by) values (s.id, r.payload, 'restore', auth.uid());
  perform app.audit(s.business_id, 'content.restored', 'site_section', s.page || '/' || s.key, jsonb_build_object('revision', p_revision), null);
end $$;

create or replace function public.submit_contact_message(p_business uuid, p_name text, p_phone text, p_email text, p_message text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.flag_enabled(p_business, 'contact_form') then raise exception 'contact_form_disabled' using errcode = 'P0001'; end if;
  if not app.rate_limit('contact:' || p_business::text || ':' || coalesce(app.normalize_phone(p_phone), '') || coalesce(lower(p_email), ''), 3, interval '1 hour')
     or not app.rate_limit('contact:global:' || p_business::text, 60, interval '1 hour') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.contact_messages(business_id, name, phone, email, message)
    values (p_business, trim(p_name), nullif(trim(p_phone), ''), nullif(trim(p_email), ''), trim(p_message));
  perform app.notify(p_business, 'contact_message', 'Nuevo mensaje de contacto', left(trim(p_name), 60), '/admin/website', 'admin', 'contact_message', null);
end $$;

revoke execute on function public.cms_publish_section(uuid), public.cms_unpublish_section(uuid), public.cms_restore_revision(bigint) from public, anon;
grant execute on function public.cms_publish_section(uuid), public.cms_unpublish_section(uuid), public.cms_restore_revision(bigint) to authenticated;
grant execute on function public.submit_contact_message(uuid, text, text, text, text) to anon, authenticated;

-- RLS ------------------------------------------------------------------------
alter table public.site_sections enable row level security;
alter table public.content_revisions enable row level security;
alter table public.faqs enable row level security;
alter table public.testimonials enable row level security;
alter table public.gallery_items enable row level security;
alter table public.promotional_banners enable row level security;
alter table public.promotions enable row level security;
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.memberships enable row level security;
alter table public.membership_transactions enable row level security;
alter table public.loyalty_accounts enable row level security;
alter table public.loyalty_transactions enable row level security;
alter table public.contact_messages enable row level security;

-- public: only published content; anon never sees drafts (published column only is exposed via views in app)
create policy sections_read on public.site_sections for select to anon, authenticated using ((visible and published is not null) or app.has_perm(business_id, 'content.manage'));
create policy faqs_read on public.faqs for select to anon, authenticated using (status = 'published' or app.has_perm(business_id, 'content.manage'));
create policy testimonials_read on public.testimonials for select to anon, authenticated using (status = 'published' or app.has_perm(business_id, 'content.manage'));
create policy gallery_read on public.gallery_items for select to anon, authenticated using (visible or app.has_perm(business_id, 'content.manage'));
create policy banners_read on public.promotional_banners for select to anon, authenticated
  using ((status = 'published' and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())) or app.has_perm(business_id, 'content.manage'));
-- drafts are never exposed to anon: column-level grant
grant select (id, business_id, page, key, sort_order, visible, published, published_at) on public.site_sections to anon;
grant select on public.site_sections to authenticated;
grant select on public.faqs, public.testimonials, public.gallery_items, public.promotional_banners to anon, authenticated;

create policy sections_manage on public.site_sections for all to authenticated using (app.has_perm(business_id, 'content.manage')) with check (app.has_perm(business_id, 'content.manage'));
create policy revisions_read on public.content_revisions for select to authenticated
  using (exists (select 1 from public.site_sections s where s.id = section_id and app.has_perm(s.business_id, 'content.manage')));
create policy faqs_manage on public.faqs for all to authenticated using (app.has_perm(business_id, 'content.manage')) with check (app.has_perm(business_id, 'content.manage'));
create policy testimonials_manage on public.testimonials for all to authenticated using (app.has_perm(business_id, 'content.manage')) with check (app.has_perm(business_id, 'content.manage'));
create policy gallery_manage on public.gallery_items for all to authenticated using (app.has_perm(business_id, 'content.manage')) with check (app.has_perm(business_id, 'content.manage'));
create policy banners_manage on public.promotional_banners for all to authenticated using (app.has_perm(business_id, 'content.manage')) with check (app.has_perm(business_id, 'content.manage'));
grant insert, update, delete on public.site_sections, public.faqs, public.testimonials, public.gallery_items, public.promotional_banners to authenticated;
grant select on public.content_revisions to authenticated;

create policy promotions_staff on public.promotions for all to authenticated using (app.has_perm(business_id, 'promotions.manage')) with check (app.has_perm(business_id, 'promotions.manage'));
create policy coupons_staff on public.coupons for all to authenticated using (app.has_perm(business_id, 'promotions.manage')) with check (app.has_perm(business_id, 'promotions.manage'));
create policy coupon_red_staff on public.coupon_redemptions for select to authenticated
  using (exists (select 1 from public.coupons c where c.id = coupon_id and app.has_perm(c.business_id, 'promotions.manage')));
grant select, insert, update, delete on public.promotions, public.coupons to authenticated;
grant select on public.coupon_redemptions to authenticated;

create policy memberships_staff on public.memberships for select to authenticated using (app.has_perm(business_id, 'customers.view'));
create policy membership_tx_staff on public.membership_transactions for select to authenticated
  using (exists (select 1 from public.memberships m where m.id = membership_id and app.has_perm(m.business_id, 'customers.view')));
create policy loyalty_staff on public.loyalty_accounts for select to authenticated using (app.has_perm(business_id, 'customers.view'));
create policy loyalty_tx_staff on public.loyalty_transactions for select to authenticated
  using (exists (select 1 from public.loyalty_accounts a where a.id = account_id and app.has_perm(a.business_id, 'customers.view')));
grant select on public.memberships, public.membership_transactions, public.loyalty_accounts, public.loyalty_transactions to authenticated;

create policy contact_staff on public.contact_messages for select to authenticated using (app.has_perm(business_id, 'content.manage'));
create policy contact_update on public.contact_messages for update to authenticated using (app.has_perm(business_id, 'content.manage')) with check (app.has_perm(business_id, 'content.manage'));
grant select, update (status) on public.contact_messages to authenticated;

-- ============================================================================
-- NIDO — 0006 Finance: payment methods, cash registers & sessions, cash
-- movements, payments (+ allocations), refunds, discounts.
--
-- Rules
--   * Financial rows are append-only. Corrections are voids / compensating
--     movements, always with user, time and reason (audited).
--   * Internal receipts are NOT tax invoices (FEL integration is separate).
--   * No card numbers, CVV or bank data are stored — only a free reference.
-- ============================================================================

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  key text not null check (key ~ '^[a-z_]{2,30}$'),
  name jsonb not null check (app.valid_i18n(name)),
  is_cash boolean not null default false,
  active boolean not null default true,
  sort_order int not null default 0,
  unique (business_id, key)
);

create table public.cash_registers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  location_id uuid references public.locations(id) on delete restrict,
  name text not null,
  active boolean not null default true
);

create table public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  register_id uuid not null references public.cash_registers(id) on delete restrict,
  status text not null default 'open' check (status in ('open','closed')),
  opening_cents bigint not null check (opening_cents >= 0),
  expected_cents bigint,
  counted_cents bigint,
  difference_cents bigint,
  close_notes text,
  opened_by uuid references auth.users(id),
  opened_at timestamptz not null default now(),
  closed_by uuid references auth.users(id),
  closed_at timestamptz
);
create unique index cash_sessions_one_open on public.cash_sessions(register_id) where status = 'open';

create table public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  cash_session_id uuid not null references public.cash_sessions(id) on delete restrict,
  kind text not null check (kind in ('opening','sale','refund','income','expense','withdrawal','tip','void')),
  amount_cents bigint not null, -- signed effect on the drawer
  payment_id uuid,
  reference text,
  reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index cash_movements_session on public.cash_movements(cash_session_id, created_at);
create trigger cash_movements_append_only before update or delete on public.cash_movements
  for each row execute function app.forbid_mutation();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  code text not null,
  table_session_id uuid references public.table_sessions(id) on delete restrict,
  cash_session_id uuid references public.cash_sessions(id) on delete restrict,
  method_key text not null,
  kind text not null default 'payment' check (kind in ('payment','refund')),
  amount_cents bigint not null check (amount_cents > 0),
  tip_cents bigint not null default 0 check (tip_cents >= 0),
  reference text check (length(reference) <= 80),
  status text not null default 'valid' check (status in ('valid','voided')),
  void_reason text,
  voided_by uuid references auth.users(id),
  voided_at timestamptz,
  idempotency_key text unique,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  unique (business_id, code)
);
create index payments_business_time on public.payments(business_id, created_at desc);
-- Only the void columns may change, exactly once.
create or replace function app.payments_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'append_only_table' using errcode = 'P0001'; end if;
  if old.status = 'voided' or new.status <> 'voided'
     or (new.amount_cents, new.method_key, new.kind, new.tip_cents, new.business_id, new.code)
        is distinct from (old.amount_cents, old.method_key, old.kind, old.tip_cents, old.business_id, old.code) then
    raise exception 'payments_immutable' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger payments_guard before update or delete on public.payments for each row execute function app.payments_guard();

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  amount_cents bigint not null -- negative for refunds
);
create index payment_allocations_order on public.payment_allocations(order_id);

create table public.discount_applications (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  kind text not null check (kind in ('percent','fixed','coupon','promotion')),
  value numeric(12,2) not null check (value >= 0),
  amount_cents bigint not null check (amount_cents >= 0),
  reference text,
  reason text not null,
  applied_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id)
);
create unique index discount_one_active_per_order on public.discount_applications(order_id) where revoked_at is null;

-- ---------------------------------------------------------------------------
create or replace function app.refresh_order_payment(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; paid bigint; refunded bigint;
begin
  select * into o from public.orders where id = p_order for update;
  select coalesce(sum(a.amount_cents) filter (where a.amount_cents > 0), 0), coalesce(-sum(a.amount_cents) filter (where a.amount_cents < 0), 0)
    into paid, refunded
    from public.payment_allocations a join public.payments p on p.id = a.payment_id
    where a.order_id = p_order and p.status = 'valid';
  update public.orders set paid_cents = paid - refunded,
    payment_status = case
      when o.status = 'cancelled' and paid - refunded = 0 then 'void'
      when refunded > 0 and paid - refunded <= 0 then 'refunded'
      when paid - refunded >= o.total_cents and o.total_cents > 0 then 'paid'
      when paid - refunded > 0 then 'partial'
      else 'pending' end
  where id = p_order;
end $$;
revoke all on function app.refresh_order_payment(uuid) from public;

create or replace function public.pos_open_cash(p_register uuid, p_opening_cents bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.cash_registers; sid uuid;
begin
  select * into r from public.cash_registers where id = p_register and active;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(r.business_id, 'cash.manage');
  if not app.flag_enabled(r.business_id, 'pos') then raise exception 'pos_disabled' using errcode = 'P0001'; end if;
  if p_opening_cents < 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  insert into public.cash_sessions(business_id, register_id, opening_cents, opened_by) values (r.business_id, r.id, p_opening_cents, auth.uid())
    returning id into sid;
  insert into public.cash_movements(business_id, cash_session_id, kind, amount_cents, reason, created_by)
    values (r.business_id, sid, 'opening', p_opening_cents, 'Apertura', auth.uid());
  perform app.audit(r.business_id, 'cash.opened', 'cash_session', sid::text, jsonb_build_object('opening_cents', p_opening_cents), null);
  perform app.signal(r.business_id, 'cash', sid::text);
  return sid;
exception when unique_violation then
  raise exception 'cash_already_open' using errcode = 'P0001';
end $$;

create or replace function public.pos_cash_movement(p_session uuid, p_kind text, p_amount_cents bigint, p_reason text, p_reference text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.cash_sessions; mid uuid;
begin
  select * into s from public.cash_sessions where id = p_session for update;
  if not found or s.status <> 'open' then raise exception 'cash_not_open' using errcode = 'P0001'; end if;
  perform app.require_perm(s.business_id, 'cash.manage');
  if p_kind not in ('income','expense','withdrawal') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  if p_amount_cents <= 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  insert into public.cash_movements(business_id, cash_session_id, kind, amount_cents, reason, reference, created_by)
    values (s.business_id, s.id, p_kind, case when p_kind = 'income' then p_amount_cents else -p_amount_cents end, p_reason, p_reference, auth.uid())
    returning id into mid;
  perform app.audit(s.business_id, 'cash.' || p_kind, 'cash_movement', mid::text, jsonb_build_object('amount_cents', p_amount_cents), p_reason);
  perform app.signal(s.business_id, 'cash', s.id::text);
  return mid;
end $$;

create or replace function public.pos_close_cash(p_session uuid, p_counted_cents bigint, p_notes text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.cash_sessions; expected bigint; diff bigint;
begin
  select * into s from public.cash_sessions where id = p_session for update;
  if not found or s.status <> 'open' then raise exception 'cash_not_open' using errcode = 'P0001'; end if;
  perform app.require_perm(s.business_id, 'cash.manage');
  if p_counted_cents < 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  select coalesce(sum(amount_cents), 0) into expected from public.cash_movements where cash_session_id = s.id;
  diff := p_counted_cents - expected;
  if diff <> 0 and coalesce(trim(p_notes), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  update public.cash_sessions set status = 'closed', expected_cents = expected, counted_cents = p_counted_cents,
    difference_cents = diff, close_notes = p_notes, closed_by = auth.uid(), closed_at = now() where id = s.id;
  perform app.audit(s.business_id, 'cash.closed', 'cash_session', s.id::text,
    jsonb_build_object('expected_cents', expected, 'counted_cents', p_counted_cents, 'difference_cents', diff), p_notes);
  if diff <> 0 then
    perform app.notify(s.business_id, 'cash_incident', 'Diferencia en cierre de caja', (diff / 100.0)::text, '/pos', 'owner', 'cash_session', s.id::text);
  end if;
  perform app.signal(s.business_id, 'cash', s.id::text);
  return jsonb_build_object('expected_cents', expected, 'counted_cents', p_counted_cents, 'difference_cents', diff);
end $$;

-- Register one or more payments (mixed methods) for a table account.
-- p_splits: [{"method": "cash", "amount_cents": 5000, "reference": "..."}]
-- p_order_ids: optional subset of orders to pay (split by orders); default oldest first.
create or replace function public.pos_register_payment(p_table_session uuid, p_splits jsonb, p_tip_cents bigint, p_order_ids uuid[],
  p_cash_session uuid, p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ts public.table_sessions; prev jsonb; sp jsonb; m public.payment_methods; pid uuid; remaining bigint; o record; take bigint;
  due bigint; total_in bigint := 0; cs public.cash_sessions; pids uuid[] := '{}'; first boolean := true; res jsonb; is_demo boolean;
begin
  select * into ts from public.table_sessions where id = p_table_session for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(ts.business_id, 'payments.register');
  select response into prev from public.idempotency_keys where key = p_idempotency_key;
  if found then return prev || jsonb_build_object('replayed', true); end if;
  if jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then raise exception 'invalid_splits' using errcode = '22023'; end if;
  if coalesce(p_tip_cents, 0) < 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if coalesce(p_tip_cents, 0) > 0 and not app.flag_enabled(ts.business_id, 'tips') then raise exception 'tips_disabled' using errcode = 'P0001'; end if;
  select coalesce(sum(total_cents - paid_cents), 0) into due from public.orders
    where table_session_id = ts.id and status <> 'cancelled' and payment_status in ('pending','partial')
      and (p_order_ids is null or id = any(p_order_ids));
  select coalesce(sum((x ->> 'amount_cents')::bigint), 0) into total_in from jsonb_array_elements(p_splits) x;
  if total_in <= 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if total_in > due then raise exception 'overpayment' using errcode = 'P0001', detail = json_build_object('due_cents', due)::text; end if;
  if p_cash_session is not null then
    select * into cs from public.cash_sessions where id = p_cash_session and business_id = ts.business_id;
    if not found or cs.status <> 'open' then raise exception 'cash_not_open' using errcode = 'P0001'; end if;
  end if;
  select b.is_demo into is_demo from public.businesses b where b.id = ts.business_id;
  for sp in select * from jsonb_array_elements(p_splits) loop
    select * into m from public.payment_methods where business_id = ts.business_id and key = sp ->> 'method' and active;
    if not found then raise exception 'invalid_method' using errcode = '22023'; end if;
    if (sp ->> 'amount_cents')::bigint <= 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
    if m.is_cash and cs.id is null then raise exception 'cash_not_open' using errcode = 'P0001'; end if;
    insert into public.payments(business_id, code, table_session_id, cash_session_id, method_key, amount_cents, tip_cents, reference, created_by,
      idempotency_key, is_demo)
      values (ts.business_id, app.next_code(ts.business_id, 'payment', 'PAG-'), ts.id, cs.id, m.key, (sp ->> 'amount_cents')::bigint,
        case when first then coalesce(p_tip_cents, 0) else 0 end, left(sp ->> 'reference', 80), auth.uid(),
        case when first then p_idempotency_key end, is_demo)
      returning id into pid;
    pids := pids || pid;
    if m.is_cash then
      insert into public.cash_movements(business_id, cash_session_id, kind, amount_cents, payment_id, created_by)
        values (ts.business_id, cs.id, 'sale', (sp ->> 'amount_cents')::bigint, pid, auth.uid());
      if first and coalesce(p_tip_cents, 0) > 0 then
        insert into public.cash_movements(business_id, cash_session_id, kind, amount_cents, payment_id, created_by)
          values (ts.business_id, cs.id, 'tip', p_tip_cents, pid, auth.uid());
      end if;
    end if;
    -- allocate oldest-first
    remaining := (sp ->> 'amount_cents')::bigint;
    for o in select id, total_cents - paid_cents as open_cents from public.orders
        where table_session_id = ts.id and status <> 'cancelled' and payment_status in ('pending','partial')
          and (p_order_ids is null or id = any(p_order_ids)) order by created_at for update loop
      exit when remaining <= 0;
      take := least(remaining, o.open_cents);
      if take > 0 then
        insert into public.payment_allocations(payment_id, order_id, amount_cents) values (pid, o.id, take);
        remaining := remaining - take;
        perform app.refresh_order_payment(o.id);
      end if;
    end loop;
    first := false;
  end loop;
  res := jsonb_build_object('ok', true, 'payment_ids', to_jsonb(pids), 'paid_cents', total_in, 'remaining_due_cents', due - total_in);
  insert into public.idempotency_keys(key, scope, business_id, response) values (p_idempotency_key, 'payment', ts.business_id, res);
  perform app.audit(ts.business_id, 'payment.registered', 'table_session', ts.id::text,
    jsonb_build_object('amount_cents', total_in, 'tip_cents', p_tip_cents, 'splits', p_splits), null);
  update public.service_requests set status = 'resolved', resolved_at = now(), resolved_by = auth.uid()
    where table_session_id = ts.id and kind = 'request_bill' and status = 'pending' and due - total_in = 0;
  perform app.signal(ts.business_id, 'orders', null);
  perform app.signal(ts.business_id, 'tables', ts.table_id::text);
  return res;
end $$;

create or replace function public.pos_void_payment(p_payment uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.payments; a record; cs public.cash_sessions;
begin
  select * into p from public.payments where id = p_payment for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(p.business_id, 'payments.void');
  if p.status = 'voided' then raise exception 'already_voided' using errcode = 'P0001'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  update public.payments set status = 'voided', void_reason = p_reason, voided_by = auth.uid(), voided_at = now() where id = p.id;
  if p.cash_session_id is not null then
    select * into cs from public.cash_sessions where id = p.cash_session_id;
    if cs.status = 'open' and exists (select 1 from public.cash_movements where payment_id = p.id) then
      insert into public.cash_movements(business_id, cash_session_id, kind, amount_cents, payment_id, reason, created_by)
        select p.business_id, p.cash_session_id, 'void', -sum(amount_cents), p.id, p_reason, auth.uid()
        from public.cash_movements where payment_id = p.id;
    end if;
  end if;
  for a in select distinct order_id from public.payment_allocations where payment_id = p.id loop
    perform app.refresh_order_payment(a.order_id);
  end loop;
  perform app.audit(p.business_id, 'payment.voided', 'payment', p.id::text, jsonb_build_object('amount_cents', p.amount_cents, 'method', p.method_key), p_reason);
  perform app.signal(p.business_id, 'orders', null);
end $$;

create or replace function public.pos_refund(p_order uuid, p_amount_cents bigint, p_method text, p_cash_session uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.orders; m public.payment_methods; pid uuid; cs public.cash_sessions;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(o.business_id, 'payments.refund');
  if p_amount_cents <= 0 or p_amount_cents > o.paid_cents then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  select * into m from public.payment_methods where business_id = o.business_id and key = p_method and active;
  if not found then raise exception 'invalid_method' using errcode = '22023'; end if;
  if m.is_cash then
    select * into cs from public.cash_sessions where id = p_cash_session and status = 'open' and business_id = o.business_id;
    if not found then raise exception 'cash_not_open' using errcode = 'P0001'; end if;
  end if;
  insert into public.payments(business_id, code, table_session_id, cash_session_id, method_key, kind, amount_cents, created_by, is_demo, reference)
    values (o.business_id, app.next_code(o.business_id, 'payment', 'DEV-'), o.table_session_id, cs.id, m.key, 'refund', p_amount_cents, auth.uid(), o.is_demo, left(p_reason, 80))
    returning id into pid;
  insert into public.payment_allocations(payment_id, order_id, amount_cents) values (pid, o.id, -p_amount_cents);
  if m.is_cash then
    insert into public.cash_movements(business_id, cash_session_id, kind, amount_cents, payment_id, reason, created_by)
      values (o.business_id, cs.id, 'refund', -p_amount_cents, pid, p_reason, auth.uid());
  end if;
  perform app.refresh_order_payment(o.id);
  perform app.audit(o.business_id, 'payment.refunded', 'order', o.id::text, jsonb_build_object('amount_cents', p_amount_cents, 'method', p_method), p_reason);
  perform app.signal(o.business_id, 'orders', o.id::text);
  return pid;
end $$;

-- Discounts: one active discount per order; never stacked by default.
create or replace function public.staff_apply_discount(p_order uuid, p_kind text, p_value numeric, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; amt bigint; max_pct numeric;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(o.business_id, 'discounts.apply');
  if o.status in ('cancelled','closed') or o.payment_status in ('paid','refunded','void') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  if p_kind not in ('percent','fixed') or p_value <= 0 then raise exception 'invalid_discount' using errcode = '22023'; end if;
  select coalesce((value ->> 'max_discount_percent')::numeric, 100) into max_pct from public.business_settings where business_id = o.business_id and key = 'finance';
  if p_kind = 'percent' and p_value > coalesce(max_pct, 100) and not app.is_owner(o.business_id) then raise exception 'discount_above_limit' using errcode = 'P0001'; end if;
  amt := case when p_kind = 'percent' then round(o.subtotal_cents * least(p_value, 100) / 100.0)::bigint else least((p_value * 100)::bigint, o.subtotal_cents) end;
  if exists (select 1 from public.discount_applications where order_id = o.id and revoked_at is null) then
    raise exception 'discount_already_applied' using errcode = 'P0001';
  end if;
  if o.subtotal_cents - amt < o.paid_cents then raise exception 'discount_below_paid' using errcode = 'P0001'; end if;
  insert into public.discount_applications(order_id, kind, value, amount_cents, reason, applied_by) values (o.id, p_kind, p_value, amt, p_reason, auth.uid());
  update public.orders set discount_cents = amt, total_cents = greatest(0, subtotal_cents - amt) where id = o.id;
  perform app.refresh_order_payment(o.id);
  perform app.audit(o.business_id, 'order.discount', 'order', o.id::text, jsonb_build_object('kind', p_kind, 'value', p_value, 'amount_cents', amt), p_reason);
  perform app.signal(o.business_id, 'orders', o.id::text);
  return jsonb_build_object('ok', true, 'discount_cents', amt);
end $$;

revoke execute on function public.pos_open_cash(uuid, bigint), public.pos_cash_movement(uuid, text, bigint, text, text),
  public.pos_close_cash(uuid, bigint, text), public.pos_register_payment(uuid, jsonb, bigint, uuid[], uuid, text),
  public.pos_void_payment(uuid, text), public.pos_refund(uuid, bigint, text, uuid, text),
  public.staff_apply_discount(uuid, text, numeric, text) from public, anon;
grant execute on function public.pos_open_cash(uuid, bigint), public.pos_cash_movement(uuid, text, bigint, text, text),
  public.pos_close_cash(uuid, bigint, text), public.pos_register_payment(uuid, jsonb, bigint, uuid[], uuid, text),
  public.pos_void_payment(uuid, text), public.pos_refund(uuid, bigint, text, uuid, text),
  public.staff_apply_discount(uuid, text, numeric, text) to authenticated;

alter table public.payment_methods enable row level security;
alter table public.cash_registers enable row level security;
alter table public.cash_sessions enable row level security;
alter table public.cash_movements enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.discount_applications enable row level security;

create policy pm_read on public.payment_methods for select to authenticated using (app.is_staff(business_id));
create policy pm_manage on public.payment_methods for all to authenticated
  using (app.has_perm(business_id, 'settings.manage')) with check (app.has_perm(business_id, 'settings.manage'));
create policy registers_read on public.cash_registers for select to authenticated using (app.has_perm(business_id, 'payments.register') or app.has_perm(business_id, 'cash.manage'));
create policy registers_manage on public.cash_registers for all to authenticated
  using (app.has_perm(business_id, 'settings.manage')) with check (app.has_perm(business_id, 'settings.manage'));
create policy cash_sessions_read on public.cash_sessions for select to authenticated using (app.has_perm(business_id, 'cash.manage') or app.has_perm(business_id, 'finance.view') or app.has_perm(business_id, 'payments.register'));
create policy cash_movements_read on public.cash_movements for select to authenticated using (app.has_perm(business_id, 'cash.manage') or app.has_perm(business_id, 'finance.view'));
create policy payments_read on public.payments for select to authenticated using (app.has_perm(business_id, 'payments.register') or app.has_perm(business_id, 'finance.view'));
create policy allocations_read on public.payment_allocations for select to authenticated
  using (exists (select 1 from public.payments p where p.id = payment_id and (app.has_perm(p.business_id, 'payments.register') or app.has_perm(p.business_id, 'finance.view'))));
create policy discounts_read on public.discount_applications for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and app.has_perm(o.business_id, 'orders.view')));
grant select on public.payment_methods, public.cash_registers, public.cash_sessions, public.cash_movements, public.payments,
  public.payment_allocations, public.discount_applications to authenticated;
grant insert, update, delete on public.payment_methods, public.cash_registers to authenticated;

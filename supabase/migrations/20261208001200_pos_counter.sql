-- Counter (mostrador) sales at the POS: a hidden, inactive "counter" table holds a short-lived session
-- per sale so that orders, payments and cash use exactly the same rules as table accounts.
alter table public.dining_tables add column kind text not null default 'table' check (kind in ('table','counter'));

create or replace function app.counter_table(p_business uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  select id into tid from public.dining_tables where business_id = p_business and kind = 'counter' limit 1;
  if tid is null then
    -- inactive: never reachable by QR, never listed on the service board
    insert into public.dining_tables(business_id, label, capacity, public_token, kind, active)
      values (p_business, 'MOSTRADOR', 50, app.random_token(18), 'counter', false)
      returning id into tid;
  end if;
  return tid;
end $$;
revoke all on function app.counter_table(uuid) from public;

-- One atomic counter sale: order (sent to kitchen) + full payment. Idempotent. Cashiers (payments.register) may sell at the counter.
create or replace function public.pos_counter_sale(p_business uuid, p_items jsonb, p_splits jsonb, p_tip_cents bigint,
  p_cash_session uuid, p_notes text, p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare prev jsonb; tid uuid; sid uuid; priced jsonb; oid uuid; total bigint; paid bigint; pay jsonb; res jsonb; ocode text;
begin
  perform app.require_perm(p_business, 'payments.register');
  if not app.flag_enabled(p_business, 'pos') then raise exception 'pos_disabled' using errcode = 'P0001'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 16 then raise exception 'invalid_idempotency_key' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('counter:' || p_business::text));
  select response into prev from public.idempotency_keys where key = p_idempotency_key;
  if found then return prev || jsonb_build_object('replayed', true); end if;
  priced := public.price_cart(p_business, p_items);
  if jsonb_array_length(priced -> 'issues') > 0 then
    return jsonb_build_object('ok', false, 'issues', priced -> 'issues', 'lines', priced -> 'lines');
  end if;
  total := (priced ->> 'subtotal_cents')::bigint;
  select coalesce(sum((x ->> 'amount_cents')::bigint), 0) into paid from jsonb_array_elements(p_splits) x;
  if paid <> total then raise exception 'payment_must_match_total' using errcode = 'P0001', detail = json_build_object('total_cents', total)::text; end if;
  tid := app.counter_table(p_business);
  insert into public.table_sessions(business_id, table_id, opened_by, waiter_staff_id) values (p_business, tid, auth.uid(), app.current_staff_id(p_business))
    returning id into sid;
  oid := app.insert_order(p_business, sid, tid, null, 'pos', 'accepted', priced, p_notes, p_idempotency_key || ':order',
    (select is_demo from public.businesses where id = p_business));
  update public.orders set accepted_at = now(), accepted_by = auth.uid() where id = oid returning code into ocode;
  pay := public.pos_register_payment(sid, p_splits, p_tip_cents, null, p_cash_session, p_idempotency_key || ':pay');
  update public.table_sessions set status = 'closed', closed_at = now(), closed_by = auth.uid(), close_reason = 'counter_sale' where id = sid;
  res := jsonb_build_object('ok', true, 'order_id', oid, 'code', ocode, 'total_cents', total, 'payment_ids', pay -> 'payment_ids');
  insert into public.idempotency_keys(key, scope, business_id, response) values (p_idempotency_key, 'counter_sale', p_business, res);
  perform app.audit(p_business, 'order.counter_sale', 'order', oid::text, jsonb_build_object('total_cents', total), null);
  perform app.signal(p_business, 'orders', oid::text);
  return res;
end $$;
revoke execute on function public.pos_counter_sale(uuid, jsonb, jsonb, bigint, uuid, text, text) from public, anon;
grant execute on function public.pos_counter_sale(uuid, jsonb, jsonb, bigint, uuid, text, text) to authenticated;

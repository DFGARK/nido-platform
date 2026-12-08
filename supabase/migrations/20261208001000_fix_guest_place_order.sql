-- Fix: plpgsql variable "status" was ambiguous with orders.status inside guest_place_order.
create or replace function public.guest_place_order(p_guest_token text, p_idempotency_key text, p_items jsonb, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare ctx record; prev jsonb; priced jsonb; v_status text; oid uuid; res jsonb; approval_mode boolean; max_per_10 int;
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
  v_status := case when (ctx.require_first_approval and not ctx.first_order_approved) or coalesce(approval_mode, false)
    then 'pending_acceptance' else 'new' end;
  oid := app.insert_order(ctx.business_id, ctx.session_id, ctx.table_id, ctx.guest_id, 'qr', v_status, priced, p_notes,
    p_idempotency_key, (select is_demo from public.businesses where id = ctx.business_id));
  select jsonb_build_object('ok', true, 'order_id', o.id, 'code', o.code, 'status', o.status, 'total_cents', o.total_cents)
    into res from public.orders o where o.id = oid;
  insert into public.idempotency_keys(key, scope, business_id, response) values (p_idempotency_key, 'order', ctx.business_id, res);
  perform app.notify(ctx.business_id, 'order_new', 'Pedido nuevo · Mesa ' || ctx.table_label, res ->> 'code',
    '/admin/orders', null, 'order', oid::text);
  perform app.signal(ctx.business_id, 'orders', oid::text);
  return res;
end $$;


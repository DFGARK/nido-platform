-- Waiters (orders.serve) can approve or reject QR orders that are pending acceptance.
create or replace function public.staff_order_action(p_order uuid, p_action text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare o record; to_status text;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  case p_action
    when 'approve' then  -- pending_acceptance -> new (waiters approve QR orders at their tables)
      if not (app.has_perm(o.business_id, 'orders.serve') or app.has_perm(o.business_id, 'orders.manage')) then
        raise exception 'forbidden' using errcode = '42501'; end if;
      if o.status <> 'pending_acceptance' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
      to_status := 'new';
      update public.table_sessions set first_order_approved = true where id = o.table_session_id;
    when 'accept' then   -- new -> accepted (kitchen or orders.manage)
      if not (app.has_perm(o.business_id, 'kitchen.operate') or app.has_perm(o.business_id, 'orders.manage')) then
        raise exception 'forbidden' using errcode = '42501'; end if;
      if o.status <> 'new' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
      to_status := 'accepted';
    when 'reject', 'cancel' then
      -- a waiter may reject an order that was never approved; anything later needs orders.manage
      if not (app.has_perm(o.business_id, 'orders.manage')
              or (p_action = 'reject' and o.status = 'pending_acceptance' and app.has_perm(o.business_id, 'orders.serve'))) then
        raise exception 'forbidden' using errcode = '42501'; end if;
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


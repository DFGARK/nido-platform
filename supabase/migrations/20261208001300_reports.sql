-- NIDO — 0013 Reports: read-only aggregates for the admin "Reportes" module.
-- SECURITY DEFINER so a role with reports.view gets totals without row access to every table;
-- the permission is checked explicitly. Dates are business-local (businesses.timezone).

create or replace function public.report_summary(p_business uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare tz text; s timestamptz; e timestamptz; res jsonb;
begin
  if not (app.has_perm(p_business, 'reports.view') or app.has_perm(p_business, 'finance.view')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_to < p_from or p_to - p_from > 366 then raise exception 'invalid_range' using errcode = '22023'; end if;
  select timezone into tz from public.businesses where id = p_business;
  s := p_from::timestamp at time zone tz;
  e := (p_to + 1)::timestamp at time zone tz;

  with o as (
    select * from public.orders where business_id = p_business and created_at >= s and created_at < e
  ), ok as (select * from o where status <> 'cancelled'),
  pay as (
    select * from public.payments where business_id = p_business and created_at >= s and created_at < e and status = 'valid'
  ), lines as (
    select i.* from public.order_items i join ok on ok.id = i.order_id where i.status <> 'cancelled'
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'orders', (select count(*) from ok),
    'cancelled_orders', (select count(*) from o where status = 'cancelled'),
    'gross_cents', coalesce((select sum(subtotal_cents) from ok), 0),
    'discount_cents', coalesce((select sum(discount_cents) from ok), 0),
    'net_cents', coalesce((select sum(total_cents) from ok), 0),
    'avg_ticket_cents', coalesce((select round(avg(total_cents)) from ok), 0),
    'collected_cents', coalesce((select sum(case when kind = 'refund' then -amount_cents else amount_cents end) from pay), 0),
    'tips_cents', coalesce((select sum(tip_cents) from pay where kind = 'payment'), 0),
    'days', coalesce((select jsonb_agg(d order by d ->> 'day') from (
        select jsonb_build_object('day', to_char((created_at at time zone tz)::date, 'YYYY-MM-DD'), 'orders', count(*),
          'net_cents', sum(total_cents), 'discount_cents', sum(discount_cents)) d
        from ok group by (created_at at time zone tz)::date) x), '[]'::jsonb),
    'by_source', coalesce((select jsonb_object_agg(source, jsonb_build_object('orders', n, 'net_cents', t)) from (
        select source, count(*) n, sum(total_cents) t from ok group by source) x), '{}'::jsonb),
    'by_method', coalesce((select jsonb_agg(jsonb_build_object('method', m.key, 'name', m.name ->> 'es', 'payments', x.n, 'amount_cents', x.t, 'tips_cents', x.tips) order by x.t desc) from (
        select method_key, count(*) n, sum(case when kind = 'refund' then -amount_cents else amount_cents end) t, sum(tip_cents) tips from pay group by method_key) x
        left join public.payment_methods m on m.business_id = p_business and m.key = x.method_key), '[]'::jsonb),
    'top_products', coalesce((select jsonb_agg(x order by (x ->> 'total_cents')::bigint desc) from (
        select jsonb_build_object('name', name_snapshot ->> 'es', 'quantity', sum(quantity), 'total_cents', sum(line_total_cents)) x
        from lines group by name_snapshot ->> 'es' order by sum(line_total_cents) desc limit 15) t), '[]'::jsonb),
    'by_category', coalesce((select jsonb_agg(x order by (x ->> 'total_cents')::bigint desc) from (
        select jsonb_build_object('name', coalesce(c.name ->> 'es', 'Sin categoría'), 'quantity', sum(l.quantity), 'total_cents', sum(l.line_total_cents)) x
        from lines l left join public.menu_products p on p.id = l.product_id left join public.menu_categories c on c.id = p.category_id
        group by c.name ->> 'es') t), '[]'::jsonb),
    'by_hour', coalesce((select jsonb_agg(jsonb_build_object('hour', h, 'orders', n) order by h) from (
        select extract(hour from created_at at time zone tz)::int h, count(*) n from ok group by 1) x), '[]'::jsonb),
    'reservations', (select jsonb_build_object(
        'total', coalesce(sum(n), 0),
        'children', coalesce(sum(ch) filter (where status in ('confirmed','checked_in','in_progress','completed')), 0),
        'by_status', coalesce(jsonb_object_agg(status, n), '{}'::jsonb))
      from (select status, count(*) n, sum(children) ch from public.reservations
            where business_id = p_business and start_at >= s and start_at < e and status <> 'draft' group by status) r),
    'walk_ins', (select count(*) from public.playroom_visits where business_id = p_business and checked_in_at >= s and checked_in_at < e and reservation_id is null),
    'events', (select jsonb_build_object(
        'inquiries', (select count(*) from public.event_inquiries where business_id = p_business and created_at >= s and created_at < e),
        'confirmed', (select count(*) from public.event_inquiries where business_id = p_business and starts_at >= s and starts_at < e and status in ('confirmed','in_preparation','done')),
        'collected_cents', coalesce((select sum(ep.amount_cents) from public.event_payments ep join public.event_inquiries i on i.id = ep.inquiry_id
          where i.business_id = p_business and ep.created_at >= s and ep.created_at < e), 0)))
  ) into res;
  return res;
end $$;
revoke all on function public.report_summary(uuid, date, date) from public, anon;
grant execute on function public.report_summary(uuid, date, date) to authenticated;

-- Row-level export of order lines for CSV (reports.export only).
create or replace function public.report_order_lines(p_business uuid, p_from date, p_to date)
returns table (created_at timestamptz, order_code text, source text, status text, product text, quantity int, unit_price_cents bigint, line_total_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
declare tz text;
begin
  if not app.has_perm(p_business, 'reports.export') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_to < p_from or p_to - p_from > 366 then raise exception 'invalid_range' using errcode = '22023'; end if;
  select timezone into tz from public.businesses where id = p_business;
  return query
    select o.created_at, o.code, o.source, o.status, i.name_snapshot ->> 'es', i.quantity, i.unit_price_cents, i.line_total_cents
    from public.orders o join public.order_items i on i.order_id = o.id
    where o.business_id = p_business and o.created_at >= p_from::timestamp at time zone tz and o.created_at < (p_to + 1)::timestamp at time zone tz
    order by o.created_at, o.code;
end $$;
revoke all on function public.report_order_lines(uuid, date, date) from public, anon;
grant execute on function public.report_order_lines(uuid, date, date) to authenticated;

create or replace function public.report_payments(p_business uuid, p_from date, p_to date)
returns table (created_at timestamptz, code text, method text, kind text, amount_cents bigint, tip_cents bigint, status text, reference text)
language plpgsql stable security definer set search_path = '' as $$
declare tz text;
begin
  if not app.has_perm(p_business, 'reports.export') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_to < p_from or p_to - p_from > 366 then raise exception 'invalid_range' using errcode = '22023'; end if;
  select timezone into tz from public.businesses where id = p_business;
  return query
    select p.created_at, p.code, p.method_key, p.kind, p.amount_cents, p.tip_cents, p.status, p.reference
    from public.payments p
    where p.business_id = p_business and p.created_at >= p_from::timestamp at time zone tz and p.created_at < (p_to + 1)::timestamp at time zone tz
    order by p.created_at;
end $$;
revoke all on function public.report_payments(uuid, date, date) from public, anon;
grant execute on function public.report_payments(uuid, date, date) to authenticated;

create or replace function public.report_reservations(p_business uuid, p_from date, p_to date)
returns table (start_at timestamptz, code text, status text, type text, children int, adults int, source text, price_estimate_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
declare tz text;
begin
  if not app.has_perm(p_business, 'reports.export') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_to < p_from or p_to - p_from > 366 then raise exception 'invalid_range' using errcode = '22023'; end if;
  select timezone into tz from public.businesses where id = p_business;
  -- deliberately no contact data: exports are for analysis, not for marketing lists
  return query
    select r.start_at, r.code, r.status, bt.name ->> 'es', r.children, r.adults, r.source, r.price_estimate_cents
    from public.reservations r join public.booking_types bt on bt.id = r.booking_type_id
    where r.business_id = p_business and r.start_at >= p_from::timestamp at time zone tz and r.start_at < (p_to + 1)::timestamp at time zone tz
      and r.status <> 'draft'
    order by r.start_at;
end $$;
revoke all on function public.report_reservations(uuid, date, date) from public, anon;
grant execute on function public.report_reservations(uuid, date, date) to authenticated;

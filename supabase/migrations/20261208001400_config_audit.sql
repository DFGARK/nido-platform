-- NIDO — 0014 Audit for configuration tables edited directly by the admin panel
-- (hours, closures, capacity, booking types and rates, catalog structure, roles).
-- Row triggers record who changed what; the panel cannot bypass them.

create or replace function app.audit_config_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r jsonb; o jsonb; b uuid; eid text;
begin
  r := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  o := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  b := coalesce((r ->> 'business_id')::uuid, (o ->> 'business_id')::uuid);
  if b is null and tg_table_name = 'booking_rates' then
    select business_id into b from public.booking_types where id = coalesce((r ->> 'booking_type_id')::uuid, (o ->> 'booking_type_id')::uuid);
  end if;
  if b is null and tg_table_name = 'role_permissions' then
    select business_id into b from public.roles where id = coalesce((r ->> 'role_id')::uuid, (o ->> 'role_id')::uuid);
  end if;
  eid := coalesce(r ->> 'id', o ->> 'id', r ->> 'role_id', o ->> 'role_id');
  if tg_op = 'UPDATE' and r = o then return new; end if;
  perform app.audit(b, 'config.' || tg_table_name || '.' || lower(tg_op), tg_table_name, eid,
    jsonb_strip_nulls(jsonb_build_object('from', o, 'to', r)), null);
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function app.audit_config_change() from public;

do $$
declare t text;
begin
  foreach t in array array['business_hours','special_hours','bookable_resources','booking_types','booking_rates',
                           'payment_methods','preparation_stations','roles','role_permissions'] loop
    execute format('create trigger t_audit_%1$s after insert or update or delete on public.%1$I for each row execute function app.audit_config_change()', t);
  end loop;
end $$;

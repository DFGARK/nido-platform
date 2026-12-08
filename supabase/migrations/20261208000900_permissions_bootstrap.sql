-- ============================================================================
-- NIDO — 0009 Permission catalog, system roles and business bootstrap.
-- app.bootstrap_business() creates a business with its default roles, feature
-- flags (commercially unconfirmed features OFF) and empty settings groups.
-- It contains NO commercial data (prices, hours, phone...): that is entered by
-- the business, or loaded by the separate DEMO seed.
-- ============================================================================

insert into public.permissions(key, module, description) values
  ('orders.view','orders','Ver pedidos'),
  ('orders.create','orders','Crear pedidos manuales'),
  ('orders.manage','orders','Aceptar, rechazar, cancelar y modificar pedidos'),
  ('orders.serve','service','Entregar pedidos y atender solicitudes de mesa'),
  ('kitchen.operate','kitchen','Operar la pantalla de cocina'),
  ('tables.operate','tables','Abrir, cerrar y trasladar mesas'),
  ('tables.manage','tables','Crear y configurar mesas y QR'),
  ('menu.manage','menu','Administrar menú y precios'),
  ('menu.availability','menu','Marcar productos agotados'),
  ('payments.register','pos','Registrar cobros'),
  ('payments.void','pos','Anular cobros'),
  ('payments.refund','pos','Registrar devoluciones'),
  ('discounts.apply','pos','Aplicar descuentos autorizados'),
  ('cash.manage','pos','Apertura, movimientos y cierre de caja'),
  ('finance.view','reports','Ver información financiera'),
  ('reservations.view','reservations','Ver reservaciones'),
  ('reservations.manage','reservations','Gestionar reservaciones y bloqueos'),
  ('reception.operate','reception','Registrar llegadas, salidas y visitas'),
  ('playroom.override_capacity','reception','Excepción autorizada de capacidad'),
  ('events.manage','events','Gestionar cumpleaños, eventos y talleres'),
  ('customers.view','customers','Ver clientes'),
  ('customers.manage','customers','Editar clientes y solicitudes de privacidad'),
  ('inventory.view','inventory','Ver inventario'),
  ('inventory.manage','inventory','Gestionar inventario'),
  ('promotions.manage','promotions','Gestionar promociones y cupones'),
  ('reports.view','reports','Ver reportes operativos'),
  ('reports.export','reports','Exportar reportes'),
  ('staff.manage','staff','Gestionar personal'),
  ('content.manage','website','Editar contenido de la página'),
  ('settings.manage','settings','Configuración del negocio'),
  ('audit.view','settings','Ver bitácora de auditoría')
on conflict (key) do nothing;

create or replace function app.bootstrap_business(p_slug text, p_name text, p_is_demo boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare bid uuid; rid uuid; r record;
begin
  insert into public.businesses(slug, name, is_demo) values (p_slug, p_name, p_is_demo) returning id into bid;
  insert into public.locations(business_id, slug, name, is_primary) values (bid, 'principal', 'Principal', true);

  for r in select * from (values
    ('owner', 'Propietario', true, array[]::text[]),
    ('admin', 'Administrador', false, array['orders.view','orders.create','orders.manage','orders.serve','kitchen.operate','tables.operate','tables.manage',
       'menu.manage','menu.availability','reservations.view','reservations.manage','reception.operate','events.manage','customers.view','customers.manage',
       'inventory.view','inventory.manage','promotions.manage','reports.view','reports.export','content.manage','discounts.apply','payments.register']),
    ('kitchen', 'Cocina', false, array['kitchen.operate','menu.availability']),
    ('waiter', 'Mesero', false, array['orders.view','orders.create','orders.serve','tables.operate','menu.availability']),
    ('cashier', 'Cajero', false, array['orders.view','payments.register','cash.manage','discounts.apply','tables.operate']),
    ('reception', 'Recepción', false, array['reservations.view','reservations.manage','reception.operate']),
    ('content_editor', 'Editor de contenido', false, array['content.manage','menu.manage'])
  ) as t(key, name, is_owner, perms) loop
    insert into public.roles(business_id, key, name, is_system, is_owner) values (bid, r.key, r.name, true, r.is_owner) returning id into rid;
    insert into public.role_permissions(role_id, permission_key) select rid, unnest(r.perms);
  end loop;

  insert into public.feature_flags(business_id, key, enabled, description) values
    (bid, 'reservations', true, 'Reservaciones del playroom'),
    (bid, 'events', true, 'Cumpleaños y eventos privados (cotizaciones)'),
    (bid, 'workshops', false, 'Talleres y actividades públicas'),
    (bid, 'qr_ordering', true, 'Pedidos por QR en mesas'),
    (bid, 'pos', false, 'Caja y cobros internos'),
    (bid, 'tips', false, 'Propinas'),
    (bid, 'inventory_basic', false, 'Inventario básico por producto'),
    (bid, 'inventory_advanced', false, 'Inventario por insumos y recetas'),
    (bid, 'memberships', false, 'Membresías'),
    (bid, 'loyalty', false, 'Programa de fidelización'),
    (bid, 'online_payments', false, 'Pagos en línea (no integrado)'),
    (bid, 'takeaway', false, 'Pedidos para llevar'),
    (bid, 'delivery', false, 'Entregas a domicilio'),
    (bid, 'ticket_printing', false, 'Impresión de tickets'),
    (bid, 'external_notifications', false, 'Notificaciones por correo / WhatsApp API'),
    (bid, 'contact_form', false, 'Formulario de contacto'),
    (bid, 'testimonials', false, 'Testimonios'),
    (bid, 'playroom_temporarily_closed', false, 'Cerrar temporalmente el playroom');

  insert into public.business_settings(business_id, key, value, is_public) values
    (bid, 'business', jsonb_build_object('name', p_name), true),
    (bid, 'contact', '{}'::jsonb, true),
    (bid, 'social', '{}'::jsonb, true),
    (bid, 'playroom_info', '{}'::jsonb, true),
    (bid, 'policies', '{}'::jsonb, true),
    (bid, 'menu_notice', '{}'::jsonb, true),
    (bid, 'appearance', '{}'::jsonb, true),
    (bid, 'ordering', jsonb_build_object('qr_mode', 'session', 'require_acceptance', false, 'max_orders_per_10min', 6), false),
    (bid, 'finance', jsonb_build_object('max_discount_percent', 20, 'prices_include_tax', true), false),
    (bid, 'inventory', jsonb_build_object('deduct_on', 'accepted'), false);

  insert into public.preparation_stations(business_id, key, name, sort_order) values
    (bid, 'kitchen', '{"es":"Cocina","en":"Kitchen"}', 1),
    (bid, 'coffee', '{"es":"Cafetería","en":"Coffee bar"}', 2),
    (bid, 'drinks', '{"es":"Bebidas","en":"Drinks"}', 3),
    (bid, 'desserts', '{"es":"Postres","en":"Desserts"}', 4);

  insert into public.payment_methods(business_id, key, name, is_cash, sort_order) values
    (bid, 'cash', '{"es":"Efectivo","en":"Cash"}', true, 1),
    (bid, 'card', '{"es":"Tarjeta","en":"Card"}', false, 2),
    (bid, 'transfer', '{"es":"Transferencia","en":"Bank transfer"}', false, 3),
    (bid, 'other', '{"es":"Otro","en":"Other"}', false, 4);
  insert into public.cash_registers(business_id, name) values (bid, 'Caja principal');

  insert into public.allergens(business_id, key, name) values
    (bid, 'gluten', '{"es":"Gluten","en":"Gluten"}'), (bid, 'dairy', '{"es":"Lácteos","en":"Dairy"}'),
    (bid, 'egg', '{"es":"Huevo","en":"Egg"}'), (bid, 'nuts', '{"es":"Frutos secos","en":"Tree nuts"}'),
    (bid, 'peanut', '{"es":"Maní","en":"Peanut"}'), (bid, 'soy', '{"es":"Soya","en":"Soy"}');
  return bid;
end $$;
revoke all on function app.bootstrap_business(text, text, boolean) from public;

-- Staff onboarding helper (server-side, service role / owner tooling).
create or replace function app.add_staff(p_business uuid, p_user uuid, p_display text, p_role_keys text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  insert into public.staff_members(business_id, user_id, display_name, location_id)
    values (p_business, p_user, p_display, (select id from public.locations where business_id = p_business and is_primary))
    on conflict (business_id, user_id) do update set display_name = excluded.display_name, active = true
    returning id into sid;
  insert into public.staff_roles(staff_member_id, role_id)
    select sid, r.id from public.roles r where r.business_id = p_business and r.key = any(p_role_keys)
    on conflict do nothing;
  insert into public.profiles(id, full_name) values (p_user, p_display) on conflict (id) do nothing;
  return sid;
end $$;
revoke all on function app.add_staff(uuid, uuid, text, text[]) from public;

-- Owner-facing staff role management (cannot modify self; owner role only by owner).
create or replace function public.staff_set_roles(p_staff uuid, p_role_keys text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare sm public.staff_members;
begin
  select * into sm from public.staff_members where id = p_staff for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_perm(sm.business_id, 'staff.manage');
  if sm.user_id = auth.uid() then raise exception 'cannot_change_own_roles' using errcode = '42501'; end if;
  if ('owner' = any(p_role_keys) or exists (select 1 from public.staff_roles sr join public.roles r on r.id = sr.role_id where sr.staff_member_id = p_staff and r.is_owner))
     and not app.is_owner(sm.business_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.staff_roles where staff_member_id = p_staff;
  insert into public.staff_roles(staff_member_id, role_id, assigned_by)
    select p_staff, r.id, auth.uid() from public.roles r where r.business_id = sm.business_id and r.key = any(p_role_keys);
  perform app.audit(sm.business_id, 'staff.roles_changed', 'staff_member', p_staff::text, jsonb_build_object('roles', p_role_keys), null);
end $$;
revoke execute on function public.staff_set_roles(uuid, text[]) from public, anon;
grant execute on function public.staff_set_roles(uuid, text[]) to authenticated;

-- Feature flag toggle with audit
create or replace function public.set_feature_flag(p_business uuid, p_key text, p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_perm(p_business, 'settings.manage');
  update public.feature_flags set enabled = p_enabled, updated_at = now(), updated_by = auth.uid() where business_id = p_business and key = p_key;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.audit(p_business, 'settings.flag', 'feature_flag', p_key, jsonb_build_object('enabled', p_enabled), null);
  perform app.signal(p_business, 'settings', p_key);
end $$;
revoke execute on function public.set_feature_flag(uuid, text, boolean) from public, anon;
grant execute on function public.set_feature_flag(uuid, text, boolean) to authenticated;

create or replace function public.set_business_setting(p_business uuid, p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare old jsonb;
begin
  perform app.require_perm(p_business, 'settings.manage');
  select value into old from public.business_settings where business_id = p_business and key = p_key for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  update public.business_settings set value = p_value, updated_at = now(), updated_by = auth.uid() where business_id = p_business and key = p_key;
  perform app.audit(p_business, 'settings.updated', 'business_setting', p_key, jsonb_build_object('from', old, 'to', p_value), null);
  perform app.signal(p_business, 'settings', p_key);
end $$;
revoke execute on function public.set_business_setting(uuid, text, jsonb) from public, anon;
grant execute on function public.set_business_setting(uuid, text, jsonb) to authenticated;

-- Session context for the signed-in user: staff memberships, roles, permissions.
create or replace function public.my_staff_context() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'staff_id', sm.id, 'business_id', sm.business_id, 'business_slug', b.slug, 'business_name', b.name, 'is_demo', b.is_demo,
    'display_name', sm.display_name, 'mfa_required', sm.mfa_required,
    'roles', (select coalesce(jsonb_agg(jsonb_build_object('key', r.key, 'name', r.name) order by r.key), '[]'::jsonb)
              from public.staff_roles sr join public.roles r on r.id = sr.role_id where sr.staff_member_id = sm.id),
    'is_owner', app.is_owner(sm.business_id),
    'permissions', case when app.is_owner(sm.business_id) then (select jsonb_agg(key order by key) from public.permissions)
      else (select coalesce(jsonb_agg(distinct rp.permission_key), '[]'::jsonb) from public.staff_roles sr
            join public.role_permissions rp on rp.role_id = sr.role_id where sr.staff_member_id = sm.id) end)), '[]'::jsonb)
  from public.staff_members sm join public.businesses b on b.id = sm.business_id
  where sm.user_id = auth.uid() and sm.active
$$;
revoke execute on function public.my_staff_context() from public, anon;
grant execute on function public.my_staff_context() to authenticated;

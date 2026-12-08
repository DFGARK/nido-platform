-- ============================================================================
-- NIDO — DEMO DATA. FICTITIOUS. NEVER LOAD INTO PRODUCTION.
-- Every price, schedule, package, table, order and person below is invented
-- for demonstration and is flagged (businesses.is_demo = true, is_demo cols).
-- Dates are relative to now() so the demo always looks current.
--
-- Usage: select demo.seed('<json map of role -> auth user id>');
-- (scripts/db.ts creates the demo auth users and calls this.)
-- ============================================================================
create schema if not exists demo;

create or replace function demo.seed(p_users jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare
  bid uuid; tz text := 'America/Guatemala'; today date := (now() at time zone 'America/Guatemala')::date;
  st_kitchen uuid; st_coffee uuid; st_drinks uuid; st_desserts uuid;
  c_hot uuid; c_cold uuid; c_drinks uuid; c_breakfast uuid; c_brunch uuid; c_desserts uuid; c_snacks uuid; c_kids uuid; c_special uuid;
  g_size uuid; g_milk uuid; g_extras uuid; g_side uuid; g_syrup uuid;
  playroom uuid; party uuid; cafe uuid; bt_play uuid; bt_party uuid;
  pk1 uuid; pk2 uuid; pk3 uuid; ex1 uuid; ex2 uuid; ex3 uuid;
  a_main uuid; a_terrace uuid; t record; s uuid; d int; k int; prod record; oid uuid; total bigint; ocode text;
  i_coffee uuid; i_milk uuid; i_flour uuid; i_sugar uuid; i_syrup uuid; rec uuid; reg uuid; cs uuid; pid uuid; n int;
  owner_id uuid := (p_users ->> 'owner')::uuid;
begin
  perform setseed(0.42);
  bid := app.bootstrap_business('nido', 'NIDO Playroom & Coffee', true);

  -- staff (demo people) ------------------------------------------------------
  perform app.add_staff(bid, (p_users ->> 'owner')::uuid, 'Propietario Demo', array['owner']);
  perform app.add_staff(bid, (p_users ->> 'admin')::uuid, 'Admin Demo', array['admin']);
  perform app.add_staff(bid, (p_users ->> 'kitchen')::uuid, 'Cocina Demo', array['kitchen']);
  perform app.add_staff(bid, (p_users ->> 'waiter')::uuid, 'Mesero Demo', array['waiter']);
  perform app.add_staff(bid, (p_users ->> 'cashier')::uuid, 'Caja Demo', array['cashier']);
  perform app.add_staff(bid, (p_users ->> 'reception')::uuid, 'Recepción Demo', array['reception']);
  perform app.add_staff(bid, (p_users ->> 'editor')::uuid, 'Editor Demo', array['content_editor']);

  -- flags: enable the optional modules so the demo can show complete flows
  update public.feature_flags set enabled = true where business_id = bid
    and key in ('workshops','pos','tips','inventory_basic','inventory_advanced','ticket_printing','contact_form');

  -- settings (DEMO values; contact data intentionally left unconfigured) -----
  update public.business_settings set value = jsonb_build_object(
      'name', 'NIDO Playroom & Coffee', 'tagline', jsonb_build_object('es','Playroom & Coffee','en','Playroom & Coffee'))
    where business_id = bid and key = 'business';
  update public.business_settings set value = jsonb_build_object(
      'address', null, 'maps_url', null, 'whatsapp', null, 'phone', null, 'email', null)
    where business_id = bid and key = 'contact';
  update public.business_settings set value = jsonb_build_object('instagram', 'https://www.instagram.com/nidoplayroomycoffee/')
    where business_id = bid and key = 'social';
  update public.business_settings set value = jsonb_build_object(
      'ages', jsonb_build_object('es','De 1 a 8 años (dato de demostración)','en','Ages 1 to 8 (demo data)'),
      'accompaniment', jsonb_build_object('es','Los niños permanecen bajo la responsabilidad de un adulto acompañante durante toda la visita (texto de demostración).','en','Children remain under the responsibility of an accompanying adult during the whole visit (demo text).'),
      'food_policy', jsonb_build_object('es','No se permite ingresar alimentos externos al playroom, salvo pasteles de cumpleaños autorizados (texto de demostración).','en','Outside food is not allowed in the playroom, except authorized birthday cakes (demo text).'),
      'rules', jsonb_build_array(
        jsonb_build_object('es','Calcetines obligatorios para niños y adultos.','en','Socks are required for kids and adults.'),
        jsonb_build_object('es','Un adulto responsable por cada grupo de niños.','en','One responsible adult per group of children.'),
        jsonb_build_object('es','Sin alimentos ni bebidas dentro del área de juego.','en','No food or drinks inside the play area.'),
        jsonb_build_object('es','Respetemos los turnos y cuidemos los materiales.','en','Take turns and look after the materials.')))
    where business_id = bid and key = 'playroom_info';
  update public.business_settings set value = jsonb_build_object(
      'cancellation', jsonb_build_object('es','Política de cancelación de demostración: puedes cancelar sin costo hasta 24 horas antes. Pendiente de aprobación por Nido.','en','Demo cancellation policy: free cancellation up to 24 hours before. Pending approval by Nido.'),
      'booking_terms', jsonb_build_object('es','Tu solicitud queda pendiente hasta que el equipo de Nido la confirme por WhatsApp (texto de demostración).','en','Your request stays pending until the Nido team confirms it via WhatsApp (demo text).'))
    where business_id = bid and key = 'policies';
  update public.business_settings set value = jsonb_build_object(
      'allergy_notice', jsonb_build_object('es','Nuestros productos se preparan en una cocina donde se manipulan gluten, lácteos, huevo y frutos secos. No podemos garantizar la ausencia total de alérgenos; consulta con nuestro personal.','en','Our products are prepared in a kitchen that handles gluten, dairy, egg and nuts. We cannot guarantee the total absence of allergens; please ask our staff.'))
    where business_id = bid and key = 'menu_notice';

  -- stations ------------------------------------------------------------------
  select id into st_kitchen from public.preparation_stations where business_id = bid and key = 'kitchen';
  select id into st_coffee from public.preparation_stations where business_id = bid and key = 'coffee';
  select id into st_drinks from public.preparation_stations where business_id = bid and key = 'drinks';
  select id into st_desserts from public.preparation_stations where business_id = bid and key = 'desserts';

  -- menu ----------------------------------------------------------------------
  insert into public.menu_categories(business_id, slug, name, sort_order) values
    (bid, 'cafe-caliente', '{"es":"Café caliente","en":"Hot coffee"}', 1) returning id into c_hot;
  insert into public.menu_categories(business_id, slug, name, sort_order) values
    (bid, 'cafe-frio', '{"es":"Café frío","en":"Iced coffee"}', 2) returning id into c_cold;
  insert into public.menu_categories(business_id, slug, name, sort_order) values
    (bid, 'bebidas', '{"es":"Bebidas","en":"Drinks"}', 3) returning id into c_drinks;
  insert into public.menu_categories(business_id, slug, name, sort_order) values
    (bid, 'desayunos', '{"es":"Desayunos","en":"Breakfast"}', 4) returning id into c_breakfast;
  insert into public.menu_categories(business_id, slug, name, sort_order) values
    (bid, 'brunch', '{"es":"Brunch","en":"Brunch"}', 5) returning id into c_brunch;
  insert into public.menu_categories(business_id, slug, name, sort_order) values
    (bid, 'postres', '{"es":"Postres","en":"Desserts"}', 6) returning id into c_desserts;
  insert into public.menu_categories(business_id, slug, name, sort_order) values
    (bid, 'snacks', '{"es":"Snacks","en":"Snacks"}', 7) returning id into c_snacks;
  insert into public.menu_categories(business_id, slug, name, sort_order) values
    (bid, 'menu-infantil', '{"es":"Menú infantil","en":"Kids menu"}', 8) returning id into c_kids;
  insert into public.menu_categories(business_id, slug, name, sort_order) values
    (bid, 'especialidades', '{"es":"Especialidades","en":"Specials"}', 9) returning id into c_special;

  insert into public.modifier_groups(business_id, kind, name, min_select, max_select, sort_order)
    values (bid, 'variant', '{"es":"Tamaño","en":"Size"}', 1, 1, 1) returning id into g_size;
  insert into public.modifiers(group_id, name, price_delta_cents, is_default, sort_order) values
    (g_size, '{"es":"Pequeño","en":"Small"}', 0, true, 1), (g_size, '{"es":"Mediano","en":"Medium"}', 400, false, 2),
    (g_size, '{"es":"Grande","en":"Large"}', 800, false, 3);
  insert into public.modifier_groups(business_id, kind, name, min_select, max_select, sort_order)
    values (bid, 'variant', '{"es":"Leche","en":"Milk"}', 1, 1, 2) returning id into g_milk;
  insert into public.modifiers(group_id, name, price_delta_cents, is_default, sort_order) values
    (g_milk, '{"es":"Leche regular","en":"Regular milk"}', 0, true, 1), (g_milk, '{"es":"Deslactosada","en":"Lactose-free"}', 300, false, 2),
    (g_milk, '{"es":"Leche de avena","en":"Oat milk"}', 600, false, 3), (g_milk, '{"es":"Leche de almendra","en":"Almond milk"}', 600, false, 4);
  insert into public.modifier_groups(business_id, kind, name, min_select, max_select, sort_order)
    values (bid, 'addon', '{"es":"Extras","en":"Extras"}', 0, 3, 3) returning id into g_extras;
  insert into public.modifiers(group_id, name, price_delta_cents, sort_order) values
    (g_extras, '{"es":"Shot extra de espresso","en":"Extra espresso shot"}', 600, 1), (g_extras, '{"es":"Crema batida","en":"Whipped cream"}', 400, 2);
  insert into public.modifier_groups(business_id, kind, name, min_select, max_select, sort_order)
    values (bid, 'addon', '{"es":"Jarabe","en":"Syrup"}', 0, 1, 4) returning id into g_syrup;
  insert into public.modifiers(group_id, name, price_delta_cents, sort_order) values
    (g_syrup, '{"es":"Vainilla","en":"Vanilla"}', 500, 1), (g_syrup, '{"es":"Caramelo","en":"Caramel"}', 500, 2), (g_syrup, '{"es":"Avellana","en":"Hazelnut"}', 500, 3);
  insert into public.modifier_groups(business_id, kind, name, min_select, max_select, sort_order)
    values (bid, 'addon', '{"es":"Acompañamiento extra","en":"Extra side"}', 0, 2, 5) returning id into g_side;
  insert into public.modifiers(group_id, name, price_delta_cents, sort_order) values
    (g_side, '{"es":"Porción de fruta","en":"Fruit side"}', 1200, 1), (g_side, '{"es":"Porción de tocino","en":"Bacon side"}', 1500, 2);

  -- products: (category, station, slug, es, en, desc_es, desc_en, price, featured, tags, groups)
  for prod in select * from (values
    (c_hot, st_coffee, 'espresso', 'Espresso', 'Espresso', 'Shot doble de café de altura.', 'Double shot of highland coffee.', 1800, false, '{}'::text[], array['extras']),
    (c_hot, st_coffee, 'americano', 'Americano', 'Americano', 'Espresso alargado con agua caliente.', 'Espresso lengthened with hot water.', 2000, false, '{}', array['size','extras']),
    (c_hot, st_coffee, 'cappuccino', 'Cappuccino', 'Cappuccino', 'Espresso con leche vaporizada y espuma sedosa.', 'Espresso with steamed milk and silky foam.', 2500, true, '{favorito}', array['size','milk','extras','syrup']),
    (c_hot, st_coffee, 'latte', 'Latte', 'Latte', 'Espresso suave con abundante leche.', 'Smooth espresso with plenty of milk.', 2600, false, '{}', array['size','milk','extras','syrup']),
    (c_hot, st_coffee, 'chocolate-caliente', 'Chocolate caliente', 'Hot chocolate', 'Cacao cremoso, ideal para compartir.', 'Creamy cocoa, perfect for sharing.', 2400, false, '{}', array['size','milk']),
    (c_cold, st_coffee, 'iced-latte', 'Iced latte', 'Iced latte', 'Espresso, leche fría y hielo.', 'Espresso, cold milk and ice.', 2800, true, '{}', array['size','milk','syrup']),
    (c_cold, st_coffee, 'cold-brew', 'Cold brew', 'Cold brew', 'Café extraído en frío durante 18 horas.', 'Coffee steeped cold for 18 hours.', 2700, false, '{}', array['size']),
    (c_cold, st_coffee, 'frappe-caramelo', 'Frappé de caramelo', 'Caramel frappé', 'Café licuado con caramelo y crema.', 'Blended coffee with caramel and cream.', 3200, false, '{}', array['size','milk']),
    (c_drinks, st_drinks, 'limonada', 'Limonada natural', 'Fresh lemonade', 'Limón recién exprimido.', 'Freshly squeezed lemon.', 1800, false, '{}', array['size']),
    (c_drinks, st_drinks, 'jugo-naranja', 'Jugo de naranja', 'Orange juice', 'Naranja natural.', 'Fresh orange.', 2000, false, '{}', array[]::text[]),
    (c_drinks, st_drinks, 'te-frutal', 'Té frutal', 'Fruit tea', 'Infusión de frutos rojos, caliente o fría.', 'Red berry infusion, hot or iced.', 1800, false, '{}', array[]::text[]),
    (c_breakfast, st_kitchen, 'pancakes', 'Pancakes', 'Pancakes', 'Torre de pancakes con miel y frutos rojos.', 'Pancake stack with honey and berries.', 3800, true, '{favorito}', array['side']),
    (c_breakfast, st_kitchen, 'huevos-al-gusto', 'Huevos al gusto', 'Eggs your way', 'Huevos, frijoles, plátano y pan.', 'Eggs, beans, plantain and bread.', 4200, false, '{}', array['side']),
    (c_breakfast, st_kitchen, 'bowl-yogurt', 'Bowl de yogurt', 'Yogurt bowl', 'Yogurt griego, granola y fruta.', 'Greek yogurt, granola and fruit.', 3400, false, '{vegetariano}', array[]::text[]),
    (c_brunch, st_kitchen, 'tostada-aguacate', 'Tostada de aguacate', 'Avocado toast', 'Pan de masa madre, aguacate y huevo pochado.', 'Sourdough, avocado and poached egg.', 4600, true, '{vegetariano}', array['side']),
    (c_brunch, st_kitchen, 'croque-nido', 'Croque Nido', 'Croque Nido', 'Sándwich gratinado de jamón y queso.', 'Gratinated ham and cheese sandwich.', 4800, false, '{}', array['side']),
    (c_desserts, st_desserts, 'croissant', 'Croissant de mantequilla', 'Butter croissant', 'Hojaldre horneado cada mañana.', 'Flaky pastry baked every morning.', 3000, false, '{}', array[]::text[]),
    (c_desserts, st_desserts, 'brownie', 'Brownie tibio', 'Warm brownie', 'Con helado de vainilla.', 'With vanilla ice cream.', 3200, false, '{}', array[]::text[]),
    (c_desserts, st_desserts, 'cheesecake', 'Cheesecake de frutos rojos', 'Berry cheesecake', 'Porción individual.', 'Single slice.', 3500, false, '{}', array[]::text[]),
    (c_snacks, st_kitchen, 'papas-horneadas', 'Papas horneadas', 'Baked fries', 'Con dip de la casa.', 'With house dip.', 2400, false, '{}', array[]::text[]),
    (c_snacks, st_kitchen, 'nachos', 'Nachos para compartir', 'Sharing nachos', 'Queso, frijol y pico de gallo.', 'Cheese, beans and pico de gallo.', 4200, false, '{}', array[]::text[]),
    (c_kids, st_kitchen, 'mini-pancakes', 'Mini pancakes', 'Mini pancakes', 'Pancakes pequeños con fruta.', 'Small pancakes with fruit.', 2600, false, '{niños}', array[]::text[]),
    (c_kids, st_kitchen, 'quesadilla-kids', 'Quesadilla kids', 'Kids quesadilla', 'Tortilla con queso y fruta.', 'Cheese tortilla with fruit.', 2800, false, '{niños}', array[]::text[]),
    (c_kids, st_drinks, 'licuado-fresa', 'Licuado de fresa', 'Strawberry smoothie', 'Fresa y leche.', 'Strawberry and milk.', 2200, false, '{niños}', array['milk']),
    (c_special, st_coffee, 'latte-de-temporada', 'Latte de temporada', 'Seasonal latte', 'Receta especial del mes.', 'Special recipe of the month.', 3300, true, '{temporada}', array['size','milk'])
  ) as x(cat, station, slug, es, en, des, den, price, featured, tags, groups) loop
    insert into public.menu_products(business_id, category_id, station_id, slug, name, description, price_cents, featured, tags, sort_order, is_demo)
      values (bid, prod.cat, prod.station, prod.slug, jsonb_build_object('es', prod.es, 'en', prod.en),
        jsonb_build_object('es', prod.des, 'en', prod.den), prod.price, prod.featured, prod.tags,
        (select count(*) from public.menu_products where business_id = bid), true)
      returning id into oid;
    insert into public.product_modifier_groups(product_id, group_id, sort_order)
      select oid, case g when 'size' then g_size when 'milk' then g_milk when 'extras' then g_extras when 'syrup' then g_syrup when 'side' then g_side end, ord
      from unnest(prod.groups) with ordinality as u(g, ord);
  end loop;
  -- allergens & one sold-out product to demonstrate the state
  insert into public.product_allergens(product_id, allergen_id)
    select p.id, a.id from public.menu_products p, public.allergens a
    where p.business_id = bid and a.business_id = bid and (
      (a.key = 'dairy' and p.slug in ('cappuccino','latte','chocolate-caliente','iced-latte','frappe-caramelo','pancakes','croque-nido','croissant','brownie','cheesecake','bowl-yogurt','mini-pancakes','quesadilla-kids','licuado-fresa','latte-de-temporada'))
      or (a.key = 'gluten' and p.slug in ('pancakes','croque-nido','croissant','brownie','cheesecake','tostada-aguacate','mini-pancakes','quesadilla-kids','huevos-al-gusto'))
      or (a.key = 'egg' and p.slug in ('pancakes','huevos-al-gusto','tostada-aguacate','brownie','cheesecake','mini-pancakes')));
  insert into public.product_allergens(product_id, allergen_id, level)
    select p.id, a.id, 'may_contain' from public.menu_products p, public.allergens a
    where p.business_id = bid and a.business_id = bid and a.key = 'nuts' and p.slug in ('brownie','bowl-yogurt');
  update public.menu_products set sold_out = true where business_id = bid and slug = 'cheesecake';

  -- resources, hours, booking types (DEMO) -----------------------------------
  insert into public.bookable_resources(business_id, key, name, capacity_children, capacity_adults, capacity_total, hard_max_total, show_exact_spots)
    values (bid, 'playroom', '{"es":"Playroom","en":"Playroom"}', 20, 25, null, 50, true) returning id into playroom;
  insert into public.bookable_resources(business_id, key, name, capacity_total)
    values (bid, 'party_room', '{"es":"Salón de fiestas","en":"Party room"}', 40) returning id into party;
  insert into public.bookable_resources(business_id, key, name, capacity_total)
    values (bid, 'cafe', '{"es":"Cafetería","en":"Café"}', 60) returning id into cafe;
  -- Tue–Sun 09:00–19:00 (DEMO); Monday closed
  insert into public.business_hours(business_id, weekday, open_time, close_time)
    select bid, w, '09:00', '19:00' from generate_series(0, 6) w where w <> 1;
  insert into public.special_hours(business_id, day, closed, note)
    values (bid, today + 9, true, '{"es":"Cierre por mantenimiento (demo)","en":"Closed for maintenance (demo)"}');

  insert into public.booking_types(business_id, key, name, description, resource_id, durations_minutes, slot_interval_minutes, hold_minutes,
    lead_time_minutes, max_days_ahead, min_children, max_children, min_adults, max_adults, included_adults_per_booking, sibling_discount_bps, sort_order)
    values (bid, 'playroom_visit', '{"es":"Visita al playroom","en":"Playroom visit"}',
      '{"es":"Tiempo de juego en el playroom con un adulto acompañante.","en":"Play time in the playroom with an accompanying adult."}',
      playroom, '{60,90,120}', 30, 30, 60, 45, 1, 8, 1, 6, 1, 1000, 1)
    returning id into bt_play;
  insert into public.booking_types(business_id, key, name, resource_id, durations_minutes, slot_interval_minutes, cleanup_minutes, hold_minutes,
    lead_time_minutes, max_days_ahead, min_children, max_children, min_adults, max_adults, exclusive, public, sort_order)
    values (bid, 'party_room', '{"es":"Salón privado","en":"Private room"}', party, '{180}', 60, 60, 120, 1440, 120, 0, 40, 1, 40, true, false, 2)
    returning id into bt_party;
  insert into public.booking_rates(booking_type_id, kind, label, amount_cents, days, is_demo) values
    (bt_play, 'child_hour', '{"es":"Por niño, por hora (entre semana)","en":"Per child, per hour (weekdays)"}', 3500, 'weekday', true),
    (bt_play, 'child_hour', '{"es":"Por niño, por hora (fin de semana)","en":"Per child, per hour (weekends)"}', 4500, 'weekend', true),
    (bt_play, 'adult_extra', '{"es":"Adulto adicional","en":"Additional adult"}', 1500, 'all', true);

  -- reservations over the next days (DEMO people) -----------------------------
  for d, k in select * from (values (0, 1), (1, 2), (1, 3), (2, 4), (3, 5), (5, 6), (6, 7)) v(a, b) loop
    if extract(dow from today + d) = 1 then continue; end if;
    insert into public.reservations(business_id, code, booking_type_id, resource_id, status, start_at, end_at, children, adults,
      contact_name, contact_phone, source, policies_accepted_at, hold_expires_at, price_estimate_cents, is_demo, confirmed_at)
    values (bid, app.next_code(bid, 'reservation', 'NIDO-'), bt_play, playroom,
      case when k % 3 = 0 then 'pending' else 'confirmed' end,
      ((today + d) + make_time(10 + (k % 6), 0, 0)) at time zone tz,
      ((today + d) + make_time(10 + (k % 6), 0, 0)) at time zone tz + interval '90 minutes',
      1 + (k % 3), 1 + (k % 2),
      (array['Familia Demo López','Familia Demo Pérez','Familia Demo Ramírez','Familia Demo Castillo','Familia Demo Morales','Familia Demo Herrera','Familia Demo Díaz'])[k],
      '+502 5555 00' || lpad(k::text, 2, '0'), (array['web','whatsapp','phone'])[1 + k % 3], now(),
      case when k % 3 = 0 then now() + interval '25 minutes' end, (1 + (k % 3)) * 5250, true,
      case when k % 3 = 0 then null else now() end);
  end loop;
  insert into public.reservation_status_history(reservation_id, to_status)
    select id, status from public.reservations where business_id = bid;

  -- walk-in currently playing (counts toward live occupancy)
  insert into public.playroom_visits(business_id, resource_id, label, children, adults, checked_in_at, expected_end_at, purchased_minutes)
    values (bid, playroom, 'Visita demo', 2, 1, now() - interval '20 minutes', now() + interval '40 minutes', 60);

  -- event packages (FICTITIOUS, for demo only) -------------------------------
  insert into public.event_packages(business_id, slug, name, description, base_price_cents, deposit_bps, duration_minutes, guests_included,
      children_included, adults_included, extra_child_cents, extra_adult_cents, includes, blocks_scope, sort_order, status, is_demo)
    values (bid, 'nido-mini', '{"es":"Paquete Brote (demo)","en":"Sprout package (demo)"}',
      '{"es":"Una celebración íntima para los más pequeños.","en":"An intimate celebration for the little ones."}',
      150000, 3000, 180, 25, 12, 13, 9000, 4000,
      '[{"es":"3 horas de salón privado","en":"3 hours of private room"},{"es":"Acceso al playroom para los niños","en":"Playroom access for the kids"},{"es":"Decoración básica en tonos Nido","en":"Basic decoration in Nido tones"},{"es":"Bebidas para niños","en":"Kids drinks"}]',
      'party_room', 1, 'published', true) returning id into pk1;
  insert into public.event_packages(business_id, slug, name, description, base_price_cents, deposit_bps, duration_minutes, guests_included,
      children_included, adults_included, extra_child_cents, extra_adult_cents, includes, blocks_scope, sort_order, status, is_demo)
    values (bid, 'nido-pluma', '{"es":"Paquete Pluma (demo)","en":"Feather package (demo)"}',
      '{"es":"La fiesta completa: juego, merienda y anfitriona.","en":"The full party: play, snacks and a host."}',
      260000, 3000, 180, 40, 20, 20, 8500, 3500,
      '[{"es":"3 horas de salón privado","en":"3 hours of private room"},{"es":"Playroom exclusivo la última hora","en":"Exclusive playroom for the last hour"},{"es":"Merienda infantil","en":"Kids snack"},{"es":"Anfitriona de actividades","en":"Activities host"},{"es":"Decoración temática","en":"Themed decoration"}]',
      'party_room', 2, 'published', true) returning id into pk2;
  insert into public.event_packages(business_id, slug, name, description, base_price_cents, duration_minutes, includes, blocks_scope, sort_order, status, is_demo)
    values (bid, 'nido-a-medida', '{"es":"Nido a medida (demo)","en":"Tailor-made (demo)"}',
      '{"es":"Cerramos el establecimiento para tu evento. Precio según cotización.","en":"We close the venue for your event. Price upon quote."}',
      null, 240, '[{"es":"Todo el establecimiento","en":"The whole venue"},{"es":"Menú personalizado","en":"Custom menu"}]', 'venue', 3, 'published', true)
    returning id into pk3;
  insert into public.event_extras(business_id, name, price_cents, pricing, sort_order, is_demo) values
    (bid, '{"es":"Pastel personalizado","en":"Custom cake"}', 45000, 'flat', 1, true) returning id into ex1;
  insert into public.event_extras(business_id, name, price_cents, pricing, sort_order, is_demo) values
    (bid, '{"es":"Bolsitas de recuerdo","en":"Party favors"}', 2500, 'per_child', 2, true) returning id into ex2;
  insert into public.event_extras(business_id, name, price_cents, pricing, sort_order, is_demo) values
    (bid, '{"es":"Pintacaritas","en":"Face painting"}', 35000, 'flat', 3, true) returning id into ex3;

  insert into public.event_inquiries(business_id, code, package_id, status, event_date, start_time, duration_minutes, starts_at, ends_at,
      guests, children, adults, contact_name, contact_phone, estimate_cents, quoted_total_cents, deposit_required_cents, blocks_resource_keys, is_demo)
    values (bid, app.next_code(bid, 'event', 'EVT-'), pk2, 'quote_sent', today + 12, '15:00', 180,
      ((today + 12) + time '15:00') at time zone tz, ((today + 12) + time '18:00') at time zone tz,
      34, 18, 16, 'Familia Demo Ortega', '+502 5555 0101', 260000, 305000, 91500, '{party_room}', true);
  insert into public.event_inquiry_history(inquiry_id, to_status) select id, status from public.event_inquiries where business_id = bid;
  -- link demo bookings to (demo) customer records so the CRM has history
  update public.reservations set customer_id = app.upsert_customer(bid, contact_name, contact_phone, null, true) where business_id = bid;
  update public.event_inquiries set customer_id = app.upsert_customer(bid, contact_name, contact_phone, null, true) where business_id = bid;

  -- workshops (demo) ------------------------------------------------------------
  insert into public.public_events(business_id, slug, title, description, starts_at, ends_at, price_cents, capacity, status, is_demo) values
    (bid, 'taller-pintura-sensorial', '{"es":"Taller de pintura sensorial (demo)","en":"Sensory painting workshop (demo)"}',
     '{"es":"Exploración de colores y texturas para niños de 2 a 5 años.","en":"Colors and textures exploration for ages 2 to 5."}',
     ((today + 4) + time '10:00') at time zone tz, ((today + 4) + time '11:30') at time zone tz, 9500, 12, 'published', true),
    (bid, 'cuentacuentos-sabado', '{"es":"Cuentacuentos del sábado (demo)","en":"Saturday storytelling (demo)"}',
     '{"es":"Historias, música y movimiento en familia.","en":"Stories, music and movement for families."}',
     ((today + 6) + time '16:00') at time zone tz, ((today + 6) + time '17:00') at time zone tz, 0, 20, 'published', true);

  -- tables ----------------------------------------------------------------------
  insert into public.dining_areas(business_id, name, sort_order) values (bid, '{"es":"Salón","en":"Main room"}', 1) returning id into a_main;
  insert into public.dining_areas(business_id, name, sort_order) values (bid, '{"es":"Terraza junto al playroom","en":"Playroom terrace"}', 2) returning id into a_terrace;
  insert into public.dining_tables(business_id, area_id, label, capacity, grid_x, grid_y)
    select bid, case when g.x <= 6 then a_main else a_terrace end, 'M' || g.x, case when g.x in (3,6) then 6 else 4 end,
      ((g.x - 1) % 4) * 2, ((g.x - 1) / 4) * 2
    from generate_series(1, 10) as g(x);

  -- historic orders for the last 30 days (closed & paid) ------------------------
  select id into cs from public.cash_registers where business_id = bid;
  for d in 1..30 loop
    if extract(dow from today - d) = 1 then continue; end if;
    for k in 1..(6 + floor(random() * 10))::int loop
      select * into t from public.dining_tables where business_id = bid order by random() limit 1;
      insert into public.table_sessions(business_id, table_id, status, opened_at, closed_at, guests)
        values (bid, t.id, 'closed', ((today - d) + make_time(9 + floor(random() * 9)::int, floor(random() * 60)::int, 0)) at time zone tz,
          null, 2 + floor(random() * 3)::int) returning id into s;
      update public.table_sessions set closed_at = opened_at + interval '75 minutes' where id = s;
      ocode := app.next_code(bid, 'order', 'P-');
      insert into public.orders(business_id, code, table_session_id, table_id, source, status, payment_status, created_at, accepted_at, ready_at, delivered_at, closed_at, is_demo)
        select bid, ocode, s, t.id, (array['qr','qr','staff'])[1 + floor(random() * 3)::int], 'closed', 'paid',
          ts.opened_at + interval '5 minutes', ts.opened_at + interval '6 minutes', ts.opened_at + interval '6 minutes' + make_interval(mins => 6 + floor(random() * 14)::int),
          ts.opened_at + interval '25 minutes', ts.closed_at, true
        from public.table_sessions ts where ts.id = s returning id into oid;
      insert into public.order_items(order_id, product_id, station_id, name_snapshot, unit_price_cents, quantity, line_total_cents, status, created_at, ready_at, delivered_at)
        select oid, p.id, p.station_id, p.name, p.price_cents, q, p.price_cents * q, 'delivered', o.created_at, o.ready_at, o.delivered_at
        from (select * from public.menu_products where business_id = bid and slug <> 'cheesecake' order by random() limit (1 + floor(random() * 3))::int) p
        cross join lateral (select 1 + floor(random() * 2)::int as q) qq
        join public.orders o on o.id = oid;
      select sum(line_total_cents) into total from public.order_items where order_id = oid;
      update public.orders set subtotal_cents = total, total_cents = total, paid_cents = total where id = oid;
      insert into public.payments(business_id, code, table_session_id, method_key, amount_cents, created_at, is_demo)
        select bid, app.next_code(bid, 'payment', 'PAG-'), s, (array['cash','card','card','transfer'])[1 + floor(random() * 4)::int], total, ts.closed_at, true
        from public.table_sessions ts where ts.id = s returning id into pid;
      insert into public.payment_allocations(payment_id, order_id, amount_cents) values (pid, oid, total);
    end loop;
  end loop;

  -- today: open tables with live orders -----------------------------------------
  for t in select * from public.dining_tables where business_id = bid and label in ('M1','M2','M4','M7') order by label loop
    insert into public.table_sessions(business_id, table_id, guests, opened_at, access_code)
      values (bid, t.id, 3, now() - interval '35 minutes', case when t.label = 'M7' then '4821' end) returning id into s;
    if t.label = 'M1' then
      ocode := app.next_code(bid, 'order', 'P-');
      insert into public.orders(business_id, code, table_session_id, table_id, source, status, created_at, is_demo)
        values (bid, ocode, s, t.id, 'qr', 'new', now() - interval '3 minutes', true) returning id into oid;
      insert into public.order_items(order_id, product_id, station_id, name_snapshot, unit_price_cents, quantity, line_total_cents, notes)
        select oid, id, station_id, name, price_cents, 2, price_cents * 2, case when slug = 'pancakes' then 'Sin miel, por favor' end
        from public.menu_products where business_id = bid and slug in ('pancakes','iced-latte');
    elsif t.label = 'M2' then
      ocode := app.next_code(bid, 'order', 'P-');
      insert into public.orders(business_id, code, table_session_id, table_id, source, status, created_at, accepted_at, is_demo)
        values (bid, ocode, s, t.id, 'qr', 'in_preparation', now() - interval '12 minutes', now() - interval '11 minutes', true) returning id into oid;
      insert into public.order_items(order_id, product_id, station_id, name_snapshot, unit_price_cents, quantity, line_total_cents, status, started_at, ready_at)
        select oid, id, station_id, name, price_cents, 1, price_cents,
          case when slug = 'cappuccino' then 'ready' else 'preparing' end, now() - interval '9 minutes',
          case when slug = 'cappuccino' then now() - interval '4 minutes' end
        from public.menu_products where business_id = bid and slug in ('cappuccino','tostada-aguacate','mini-pancakes');
    elsif t.label = 'M4' then
      ocode := app.next_code(bid, 'order', 'P-');
      insert into public.orders(business_id, code, table_session_id, table_id, source, status, created_at, accepted_at, ready_at, delivered_at, is_demo)
        values (bid, ocode, s, t.id, 'staff', 'delivered', now() - interval '30 minutes', now() - interval '29 minutes', now() - interval '18 minutes', now() - interval '15 minutes', true) returning id into oid;
      insert into public.order_items(order_id, product_id, station_id, name_snapshot, unit_price_cents, quantity, line_total_cents, status, ready_at, delivered_at)
        select oid, id, station_id, name, price_cents, 1, price_cents, 'delivered', now() - interval '18 minutes', now() - interval '15 minutes'
        from public.menu_products where business_id = bid and slug in ('latte','croissant','limonada');
      insert into public.service_requests(business_id, table_session_id, table_id, kind, created_at) values (bid, s, t.id, 'request_bill', now() - interval '2 minutes');
    end if;
    if oid is not null then
      update public.orders set subtotal_cents = (select sum(line_total_cents) from public.order_items where order_id = oid),
        total_cents = (select sum(line_total_cents) from public.order_items where order_id = oid) where id = oid;
      insert into public.order_status_history(order_id, to_status) select oid, status from public.orders where id = oid;
      oid := null;
    end if;
  end loop;
  update public.dining_tables set service_status = 'needs_cleaning' where business_id = bid and label = 'M5';
  update public.dining_tables set service_status = 'out_of_service' where business_id = bid and label = 'M10';

  -- inventory (DEMO quantities) -------------------------------------------------
  insert into public.suppliers(business_id, name, is_demo) values (bid, 'Proveedor Demo de Café', true);
  insert into public.inventory_items(business_id, name, unit, quantity, min_quantity, unit_cost_cents, is_demo) values
    (bid, 'Café en grano', 'g', 4800, 1000, 30, true) returning id into i_coffee;
  insert into public.inventory_items(business_id, name, unit, quantity, min_quantity, unit_cost_cents, is_demo) values
    (bid, 'Leche entera', 'ml', 9000, 4000, 2, true) returning id into i_milk;
  insert into public.inventory_items(business_id, name, unit, quantity, min_quantity, unit_cost_cents, is_demo) values
    (bid, 'Harina', 'g', 2500, 3000, 1, true) returning id into i_flour;
  insert into public.inventory_items(business_id, name, unit, quantity, min_quantity, unit_cost_cents, is_demo) values
    (bid, 'Azúcar', 'g', 6000, 1500, 1, true) returning id into i_sugar;
  insert into public.inventory_items(business_id, name, unit, quantity, min_quantity, unit_cost_cents, is_demo) values
    (bid, 'Jarabe de vainilla', 'ml', 700, 250, 8, true) returning id into i_syrup;
  insert into public.recipes(product_id) select id from public.menu_products where business_id = bid and slug = 'cappuccino' returning id into rec;
  insert into public.recipe_ingredients(recipe_id, item_id, quantity) values (rec, i_coffee, 18), (rec, i_milk, 150);
  insert into public.recipes(product_id) select id from public.menu_products where business_id = bid and slug = 'latte' returning id into rec;
  insert into public.recipe_ingredients(recipe_id, item_id, quantity) values (rec, i_coffee, 18), (rec, i_milk, 220);
  insert into public.recipes(product_id) select id from public.menu_products where business_id = bid and slug = 'pancakes' returning id into rec;
  insert into public.recipe_ingredients(recipe_id, item_id, quantity) values (rec, i_flour, 120), (rec, i_milk, 100), (rec, i_sugar, 15);
  insert into public.inventory_movements(business_id, item_id, kind, quantity, reason)
    select bid, id, 'purchase', quantity, 'Inventario inicial (demo)' from public.inventory_items where business_id = bid;
  update public.menu_products set track_stock = true, stock_qty = 12, stock_min = 4 where business_id = bid and slug = 'croissant';

  -- content (provisional copy; FAQs flagged demo) -------------------------------
  insert into public.site_sections(business_id, page, key, sort_order, draft, published, published_at) values
    (bid, 'home', 'hero', 1, '{"title":{"es":"Ellos juegan, tú disfrutas.","en":"They play, you unwind."},"subtitle":{"es":"Un espacio para descubrir, compartir y crear momentos especiales en familia.","en":"A place to discover, share and create special moments as a family."}}',
      '{"title":{"es":"Ellos juegan, tú disfrutas.","en":"They play, you unwind."},"subtitle":{"es":"Un espacio para descubrir, compartir y crear momentos especiales en familia.","en":"A place to discover, share and create special moments as a family."}}', now()),
    (bid, 'home', 'about', 2, '{"title":{"es":"Un nido para crecer juntos","en":"A nest to grow together"},"body":{"es":"Texto provisional: Nido reúne una cafetería de especialidad y un playroom pensado para la curiosidad de los más pequeños. Este texto será reemplazado por la historia oficial del negocio.","en":"Placeholder text: Nido brings together a specialty café and a playroom designed for little ones'' curiosity. This text will be replaced by the business'' official story."}}',
      '{"title":{"es":"Un nido para crecer juntos","en":"A nest to grow together"},"body":{"es":"Texto provisional: Nido reúne una cafetería de especialidad y un playroom pensado para la curiosidad de los más pequeños. Este texto será reemplazado por la historia oficial del negocio.","en":"Placeholder text: Nido brings together a specialty café and a playroom designed for little ones'' curiosity. This text will be replaced by the business'' official story."}}', now());

  insert into public.faqs(business_id, category, question, answer, status, sort_order, is_demo) values
    (bid, 'playroom', '{"es":"¿Los niños pueden quedarse solos en el playroom?","en":"Can children stay alone in the playroom?"}',
      '{"es":"Respuesta de demostración: los niños deben estar acompañados por un adulto responsable durante la visita.","en":"Demo answer: children must be accompanied by a responsible adult during the visit."}', 'published', 1, true),
    (bid, 'reservations', '{"es":"¿Mi reservación queda confirmada al enviarla?","en":"Is my booking confirmed when I submit it?"}',
      '{"es":"No. La solicitud queda registrada como pendiente y el equipo la confirma por WhatsApp.","en":"No. The request is saved as pending and the team confirms it via WhatsApp."}', 'published', 2, true),
    (bid, 'cafe', '{"es":"¿Tienen opciones sin lactosa?","en":"Do you have lactose-free options?"}',
      '{"es":"Respuesta de demostración: ofrecemos leche deslactosada y bebidas vegetales en bebidas de café.","en":"Demo answer: we offer lactose-free and plant-based milk for coffee drinks."}', 'published', 3, true),
    (bid, 'birthdays', '{"es":"¿Con cuánta anticipación debo reservar un cumpleaños?","en":"How far ahead should I book a birthday?"}',
      '{"es":"Respuesta de demostración: recomendamos solicitar tu cotización con al menos dos semanas de anticipación.","en":"Demo answer: we recommend requesting a quote at least two weeks ahead."}', 'published', 4, true),
    (bid, 'safety', '{"es":"¿Qué medidas de cuidado tiene el playroom?","en":"What care measures does the playroom have?"}',
      '{"es":"Pendiente de confirmar por Nido.","en":"Pending confirmation by Nido."}', 'draft', 5, true),
    (bid, 'payments', '{"es":"¿Qué métodos de pago aceptan?","en":"Which payment methods do you accept?"}',
      '{"es":"Pendiente de confirmar por Nido.","en":"Pending confirmation by Nido."}', 'draft', 6, true);

  insert into public.audit_logs(business_id, actor_label, action, entity_type, entity_id, reason)
    values (bid, 'system', 'demo.seeded', 'business', bid::text, 'Datos de demostración cargados');
  return bid;
end $$;

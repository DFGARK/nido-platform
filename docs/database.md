# Base de datos

PostgreSQL 16 / Supabase. El esquema completo está en `supabase/migrations/` y se aplica en orden de nombre.
Todas las tablas de negocio llevan `business_id` (preparado para varias sedes o negocios) y RLS activado.

## Migraciones

| Archivo | Contenido |
| --- | --- |
| `…0100_foundation` | negocios, sedes, perfiles, permisos, roles, personal, configuración, flags, auditoría, notificaciones, idempotencia, límites de uso, códigos correlativos; funciones `app.has_perm`, `app.require_perm`, `app.audit`, `app.notify`, `app.signal`, `app.rate_limit` |
| `…0200_catalog` | estaciones, categorías, productos, grupos de modificadores, alérgenos, disponibilidad por horario, `media_assets` |
| `…0300_tables_orders` | áreas, mesas, sesiones de mesa, sesiones de invitado, pedidos, ítems, historial, solicitudes de servicio; `price_cart`, `guest_place_order`, funciones de mesero/cocina |
| `…0400_reservations` | recursos, horarios, cierres especiales, tipos de reserva, tarifas, bloqueos, clientes, consentimientos, reservaciones, visitas al playroom, incidentes; cálculo de capacidad |
| `…0500_events` | paquetes, extras, solicitudes, cotización, pagos de eventos, tareas, talleres y su inscripción |
| `…0600_finance` | métodos de pago, cajas, sesiones de caja, movimientos, pagos, asignaciones, descuentos; POS |
| `…0700_inventory` | proveedores, insumos, movimientos, recetas; consumo automático |
| `…0800_content_marketing` | secciones del sitio con borrador/publicado y revisiones, FAQ, testimonios, galería, banners, promociones, cupones, membresías, lealtad, mensajes de contacto |
| `…0900_permissions_bootstrap` | catálogo de permisos, roles base y `app.bootstrap_business` |
| `…1000`–`…1500` | correcciones y ampliaciones: pedido de invitado, aprobación de mesero, venta de mostrador, reportes, auditoría de configuración, administración de personal |

Reglas: **nunca editar una migración aplicada**; cada cambio va en un archivo nuevo. Las variables de
plpgsql no deben llamarse igual que columnas (provoca ambigüedad).

## Relaciones principales

```
businesses ─┬─ locations
            ├─ roles ── role_permissions ── permissions
            ├─ staff_members ── staff_roles ── roles          (staff_members.user_id → auth.users)
            ├─ menu_categories ── menu_products ─┬─ product_modifier_groups ── modifier_groups ── modifiers
            │                                    ├─ product_allergens ── allergens
            │                                    └─ recipes ── recipe_ingredients ── inventory_items
            ├─ dining_areas ── dining_tables ── table_sessions ─┬─ guest_sessions
            │                                                   ├─ orders ── order_items ── order_item_modifiers
            │                                                   └─ payments ── payment_allocations ── orders
            ├─ cash_registers ── cash_sessions ── cash_movements
            ├─ bookable_resources ─┬─ booking_types ── booking_rates
            │                      ├─ availability_blocks
            │                      └─ reservations ── customers ── customer_consents
            ├─ event_packages / event_extras ── event_inquiries ─┬─ event_quote_items
            │                                                    ├─ event_payments
            │                                                    └─ event_tasks
            └─ site_sections ── content_revisions, faqs, testimonials, gallery_items, promotional_banners
```

## Operaciones críticas

| Operación | Función | Garantía |
| --- | --- | --- |
| Reservar | `create_reservation` | bloqueo por recurso + verificación de capacidad dentro del bloqueo; idempotente; retención con vencimiento |
| Reprogramar | `staff_reservation_reschedule` | misma verificación de capacidad excluyendo la propia reserva |
| Pedido QR | `guest_place_order` | precio calculado en servidor, cambio de precio = rechazo, bloqueo por sesión, idempotente, límite por 10 min |
| Cobro | `pos_register_payment` | no permite sobrepago, pagos mixtos, asignación a pedidos, idempotente |
| Anular / devolver | `pos_void_payment`, `pos_refund` | requieren permiso y motivo; generan movimientos compensatorios |
| Cierre de caja | `pos_close_cash` | esperado = suma de movimientos; diferencia exige nota y notifica |
| Confirmar evento | `staff_event_transition` | detecta conflictos con reservas y otros eventos; crea bloqueos; cancelar los libera |
| Inventario | `staff_inventory_movement`, consumo por receta | sin stock negativo salvo autorización por insumo |

## Tablas de solo inserción

`audit_logs`, `cash_movements`, `inventory_movements`, `event_payments`, `loyalty_transactions`,
`membership_transactions`: un trigger rechaza `UPDATE` y `DELETE` (incluso para el rol de servicio).
`payments` solo admite pasar de *valid* a *voided* una vez.

## Copias de seguridad

- Supabase: activar backups diarios y, si el plan lo permite, *Point-in-Time Recovery*.
- Copia lógica adicional antes de cada migración: `pg_dump --format=custom "$DATABASE_URL" > nido-$(date +%F).dump`.
- Restauración de prueba al menos una vez antes de producción, en un proyecto separado.
- Demo: basta con borrar `.data/pglite`; no contiene datos reales.

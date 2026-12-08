# Arquitectura

## Visión general

```
Navegador ──► Next.js (App Router, servidor Node)
               ├─ proxy.ts: idioma (/es,/en) y refresco de sesión Supabase en áreas internas
               ├─ app/[locale]/(site)    sitio público (Server Components)
               ├─ app/[locale]/(table)   pedido en mesa por QR
               ├─ app/(staff)/*          cocina, servicio, recepción, caja, admin, login
               ├─ app/api/staff/*        QR (PNG/SVG), reportes CSV, stream SSE en tiempo real
               ├─ app/api/cron/*         tareas programadas (Bearer CRON_SECRET)
               └─ lib/db ─► PostgreSQL (PGlite en demo · Supabase/Postgres en producción)
```

- **Toda la lógica crítica vive en PostgreSQL** (funciones `security definer` con comprobación de permisos):
  capacidad de reservas, precios de pedidos, cobros, caja, inventario, transiciones de estado y auditoría.
  El servidor Next.js valida la forma de los datos con Zod y llama a esas funciones; el navegador nunca
  decide precios, estados ni permisos.
- **Cada consulta impersona al usuario** (`lib/db/index.ts`, `withDb`): dentro de una transacción se fijan
  `request.jwt.claims` y `set local role anon|authenticated`, igual que hace la API de Supabase. Así las
  políticas RLS se aplican también a las consultas del servidor.
- **Server Actions internas** usan `lib/staff-action.ts` → `staffAction(permiso, esquemaZod, fn)`: verifica la
  sesión y el permiso, valida la entrada y devuelve `{ ok, data } | { ok: false, error, fields }` con códigos
  estables que la interfaz traduce (`components/staff/errors.ts`).

## Carpetas

| Carpeta | Contenido |
| --- | --- |
| `app/` | Rutas. `[locale]` tiene su propio layout raíz; `(staff)` otro (sin prefijo de idioma, siempre español). |
| `features/<área>/` | Consultas (`*.ts`) y Server Actions (`*-actions.ts`) por dominio: site, catalog, reservations, events, table, staff, admin, auth. |
| `components/` | UI por área (`public`, `booking`, `menu`, `table`, `kitchen`, `service`, `reception`, `pos`, `staff`, `ui`, `shared`). |
| `lib/` | Infraestructura: `db` (drivers, migraciones, errores), `auth` (sesión), `env`, `currency`, `dates`, `csv`, `qr`, `realtime`, `security`, `integrations/whatsapp`, `seo`. |
| `supabase/migrations/` | Esquema completo en SQL, en orden. |
| `supabase/local/` | Shim de Supabase Auth **solo** para PGlite y Postgres de pruebas. |
| `supabase/seed/demo.sql` | Datos ficticios de demostración. |
| `messages/` | Textos públicos `es.json` / `en.json`. |
| `tests/` | `unit`, `integration`, `e2e`, `helpers`. |
| `scripts/` | Scripts Playwright de verificación manual con capturas (desarrollo). |

## Flujos principales

**Reservación pública.** Calendario (`booking_month`, `booking_day_slots`) → formulario → `create_reservation`
(bloqueo por recurso con `app.lock_resource`, verificación de capacidad dentro del bloqueo, clave de
idempotencia, límites por teléfono) → estado *pending* con retención (`hold_expires_at`) → enlace `wa.me`
con el código → recepción confirma desde `/reception` o `/admin/reservations`. Las retenciones vencidas
dejan de contar de inmediato; `/api/cron/expire-holds` solo actualiza su estado.

**Pedido por QR.** Mesero abre la mesa (`staff_open_table`) → el cliente escanea → `join_table_session`
emite un token de invitado (guardado con hash) → `guest_place_order` recalcula precios con `price_cart` y
rechaza si cambiaron → cocina recibe en tiempo real → estados por ítem → servicio entrega → caja cobra
(`pos_register_payment`, pagos mixtos/parciales) → cierre de mesa.

**Cumpleaños / eventos.** Cotizador público (`event_quote`) → solicitud (`create_event_inquiry`, nunca es
una reserva confirmada) → admin cotiza, registra anticipo (`staff_event_payment`) y confirma
(`staff_event_transition`: detecta conflictos y crea bloqueos de espacio) → cancelar libera los bloqueos.

**Tiempo real.** Las funciones llaman `app.signal(business, canal, id)` → `pg_notify('nido_events')` →
`lib/realtime/bus.ts` mantiene un `LISTEN` por proceso → `/api/staff/stream` (SSE; solo envía el canal y un id, nunca datos)
→ hook `useLive` vuelve a consultar con los permisos de quien mira. Si se cae la conexión el cliente reintenta y vuelve a cargar el estado.

## Decisiones técnicas

- **SQL propio en lugar de ORM**: las garantías (RLS, bloqueos, append-only) quedan en la base y se prueban
  directamente; funcionan igual desde la app, el panel de Supabase o futuros clientes.
- **PGlite para la demo**: misma base PostgreSQL y mismas migraciones que producción, sin servicios
  externos ni costos.
- **Tiempo real con LISTEN/NOTIFY + SSE** en lugar de Supabase Realtime: funciona igual en la demo y en
  producción, y no expone tablas al navegador. Con Supabase requiere conexión directa o *session pooler*.
- **Dinero en centavos (`bigint`) y GTQ**; fechas en `timestamptz`, mostradas en `America/Guatemala`.
- **Registros financieros append-only**: correcciones mediante anulaciones y devoluciones, nunca edición.
- **Interfaz interna solo en español**; sitio público ES/EN con contenido editable por idioma.

## Limitaciones conocidas

Ver [pending-decisions.md](pending-decisions.md). En resumen: sin Supabase real conectado, sin subida de
imágenes a Storage, sin pagos en línea, promociones no aplicadas automáticamente en caja, WhatsApp solo por
enlaces `wa.me` (no se confirma envío).

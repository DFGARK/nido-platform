# Configuración

## Variables de entorno

| Variable | Dónde se usa | Obligatoria | Notas |
| --- | --- | --- | --- |
| `NIDO_ENV` | servidor | sí | `local`, `demo`, `staging`, `production`. Con `production` el modo demo no arranca. |
| `NEXT_PUBLIC_SITE_URL` | servidor y navegador | sí | URL pública; se usa en QR, sitemap, metadatos y enlaces. |
| `NEXT_PUBLIC_DEMO_MODE` | servidor | no | `true` = PGlite + datos ficticios + accesos de demostración. Sin definir: activo en local/demo si no hay `DATABASE_URL`; nunca en staging/producción. |
| `NIDO_PGLITE_DIR` | servidor | no | Carpeta de la base de demostración (por defecto `.data/pglite`). |
| `DATABASE_URL` | servidor | producción | Conexión PostgreSQL. Con Supabase: conexión directa o *session pooler* (puerto 5432), necesaria para `LISTEN`. |
| `DATABASE_POOL_MAX` | servidor | no | Conexiones del pool (por defecto 5). |
| `NIDO_AUTO_MIGRATE` | servidor | no | `shim` solo para Postgres local/pruebas. **Nunca** en Supabase. |
| `NEXT_PUBLIC_SUPABASE_URL` | servidor y navegador | producción | URL del proyecto Supabase. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | servidor y navegador | producción | Clave publicable (`sb_publishable_…`). Es pública por diseño; RLS protege los datos. |
| `SUPABASE_SECRET_KEY` | solo servidor | para invitar personal | Clave secreta (`sb_secret_…`, equivalente a la antigua *service_role*). Solo se usa para `inviteUserByEmail`. |
| `NIDO_SESSION_SECRET` | solo servidor | staging/producción | ≥ 32 caracteres aleatorios. En local se genera en `.data/session-secret`. |
| `CRON_SECRET` | solo servidor | si se usan tareas programadas | ≥ 16 caracteres; `Authorization: Bearer …` en `/api/cron/*`. |
| `NIDO_BUSINESS_SLUG` | servidor | no | Negocio activo (por defecto `nido`). |

Generar secretos: `openssl rand -base64 48`.

El prompt original proponía `SUPABASE_SERVICE_ROLE_KEY`; se usa `SUPABASE_SECRET_KEY` porque es el nombre de
las claves actuales de Supabase y la clave solo se necesita para invitaciones.

## Configuración desde la administración

Todo lo del negocio se edita en `/admin/settings` y queda auditado:

| Sección | Qué contiene | Estado actual |
| --- | --- | --- |
| Negocio y contacto | nombre, teléfono, WhatsApp, correo, dirección, mapa, redes | **sin datos reales** (pendiente) |
| Playroom y políticas | edades, acompañante, alimentos, reglas; políticas de reserva y cancelación; aviso del menú | textos provisionales marcados como demo |
| Horarios | semana y cierres especiales | horario de demostración (mar–dom 09:00–19:00) |
| Capacidad y tarifas | cupo de niños/adultos, límite de seguridad, duraciones, retención, tarifas | valores de demostración |
| Operación | modo QR, aprobación de pedidos, límite de pedidos por mesa, finanzas (propinas), inventario | provisional |
| Módulos | reservaciones, eventos, talleres, pedidos QR, caja, propinas, inventario, membresías, lealtad, pagos en línea, para llevar | pagos en línea, membresías, lealtad y para llevar desactivados |

Un módulo desactivado se oculta en la interfaz y las funciones de la base lo rechazan.

## Tareas programadas (opcional)

`GET /api/cron/expire-holds` con `Authorization: Bearer $CRON_SECRET` marca como vencidas las retenciones
de reserva caducadas. Sugerido: cada 5–10 minutos (Vercel Cron, Supabase `pg_cron` llamando a
`public.expire_reservation_holds()`, o cualquier programador). La capacidad no depende de esta tarea.

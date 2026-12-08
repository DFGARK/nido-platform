# Seguridad y permisos

## Capas

1. **RLS en todas las tablas.** `anon` solo lee contenido público (menú, secciones publicadas, FAQ, paquetes
   publicados). Clientes, pedidos, pagos, reservaciones, eventos, personal y auditoría no son legibles sin
   permiso. Las columnas de borrador del sitio no están concedidas a `anon`.
2. **Funciones con permiso explícito.** Cada operación interna llama `app.require_perm(business, 'permiso')`
   o `app.has_perm`. Las funciones públicas (reservar, pedir, cotizar) validan todos los datos de entrada.
3. **Servidor Next.js.** `staffAction` exige sesión y permiso antes de llamar a la base; las páginas internas
   redirigen a `/login` o `/admin/forbidden`.
4. **Navegador.** Solo muestra; nunca envía precios, totales, estados finales ni permisos que se usen.

## Roles base

| Rol | Permisos principales |
| --- | --- |
| Propietario | todos (incluye personal, configuración y auditoría) |
| Administrador | operación completa, reportes, menú, reservaciones, eventos, inventario, contenido |
| Cocina | pantalla de cocina, marcar agotados |
| Mesero | ver/crear/entregar pedidos, operar mesas, marcar agotados |
| Caja | ver pedidos, cobrar, caja, descuentos, operar mesas |
| Recepción | reservaciones, llegadas y salidas, visitas al playroom |
| Editor de contenido | contenido del sitio y menú |

El propietario puede crear roles personalizados desde `/admin/staff` combinando los 31 permisos del
catálogo (`permissions`). Nadie puede cambiar sus propios roles ni desactivarse; solo un propietario asigna
el rol de propietario. Cada cambio de roles, permisos y configuración queda en `audit_logs`.

## Protecciones específicas

- **Pedidos QR:** el token de la mesa es aleatorio y rotable; el token de invitado se guarda con hash y solo
  vale mientras la sesión de mesa está abierta; código opcional de acceso; un invitado solo ve los pedidos
  de su sesión.
- **Abuso de formularios:** límites por teléfono y globales (`app.rate_limit`) en reservas, cotizaciones,
  contacto, ingreso a mesa y pedidos; claves de idempotencia contra doble envío.
- **Datos de clientes:** solo con `customers.view`; los reportes CSV no incluyen datos de contacto; las
  celdas CSV se protegen contra inyección de fórmulas.
- **Sesiones:** en producción Supabase Auth (cookies httpOnly refrescadas en `proxy.ts`). En demo, cookie
  firmada con HMAC (`NIDO_SESSION_SECRET`). El modo demo no arranca con `NIDO_ENV=production`.
- **Secretos:** solo en el servidor (`lib/env.ts` importa `server-only`). Ninguna clave secreta usa
  `NEXT_PUBLIC_`. `.env*` está en `.gitignore` salvo `.env.example`.
- **Cabeceras:** CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`;
  áreas internas con `noindex` y `no-store`.
- **Errores:** los errores inesperados se registran en el servidor y el usuario recibe un código genérico.
- **Menores:** no se publican fotos identificables; los testimonios requieren consentimiento registrado.

## Verificación

Las pruebas `tests/integration/rls.test.ts`, `reservations.test.ts`, `finance.test.ts`, `events.test.ts` y
`concurrency.test.ts` ejecutan estas reglas contra PostgreSQL real con cada rol. Ver [testing.md](testing.md).

# NIDO Playroom & Coffee — plataforma web

Sitio público bilingüe (español / inglés) y sistema de operación interna para NIDO: playroom, cafetería,
reservaciones, pedidos por QR en mesa, cumpleaños y eventos, cocina, servicio, recepción, caja y la
administración "Nido Business".

> **Estado:** demostración funcional completa con datos ficticios. No está conectada a un Supabase real ni
> desplegada en producción. Ver [docs/PROGRESS.md](docs/PROGRESS.md) y [docs/pending-decisions.md](docs/pending-decisions.md).

## Qué incluye

| Área | Rutas |
| --- | --- |
| Sitio público (ES/EN) | `/es`, `/en`: inicio, playroom, menú, reservaciones (calendario con cupo real), cumpleaños (cotizador), eventos y talleres, nosotros, contacto, privacidad, términos |
| Pedido en mesa (QR) | `/es/mesa/<token>`: menú, carrito, pedido con precios calculados en servidor, llamar al mesero, pedir la cuenta |
| Cocina | `/kitchen`: pedidos por estación en tiempo real |
| Servicio | `/service`: mesas, sesiones, solicitudes, entrega |
| Recepción | `/reception`: llegadas, ingresos presenciales, ocupación del playroom, salidas |
| Caja (POS) | `/pos`: apertura y cierre de caja, cobros mixtos y parciales, venta de mostrador, anulaciones y devoluciones |
| Administración | `/admin`: panel, pedidos, mesas y QR, menú, reservaciones, eventos, inventario, clientes, promociones, reportes con CSV, contenido del sitio, configuración, personal y roles, auditoría, notificaciones |

## Tecnologías

- Next.js 16 (App Router, Server Actions) + React 19 + TypeScript estricto
- Tailwind CSS v4, next-intl (rutas `/es` y `/en`), Zod para validación
- PostgreSQL con migraciones SQL propias (`supabase/migrations`), Row Level Security y funciones `security definer`
- Supabase Auth en producción; PGlite (PostgreSQL embebido) en modo demostración
- Tiempo real con `LISTEN/NOTIFY` de PostgreSQL y Server-Sent Events
- Vitest (unitarias e integración) y Playwright (e2e)

## Requisitos

- Node.js 20 o superior y pnpm 10 (`corepack enable`)
- Opcional: PostgreSQL 16 para las pruebas de concurrencia
- Opcional: Google Chrome o los navegadores de Playwright para las pruebas e2e

## Instalación y uso local

No hace falta configurar nada: sin `DATABASE_URL`, el proyecto arranca en **modo demostración** con su propia
base de datos local.

**Windows (PowerShell)**

```powershell
node -v                      # debe ser 20 o superior (https://nodejs.org)
npm install -g pnpm          # una sola vez
cd C:\ruta\a\nido-platform
pnpm install
pnpm dev
```

**macOS / Linux**

```bash
corepack enable              # o: npm install -g pnpm
pnpm install
pnpm dev
```

Abre http://localhost:3000/es. La primera carga tarda unos segundos porque crea la base de demostración
en la carpeta `.data/pglite` (migraciones + datos ficticios). El personal entra en http://localhost:3000/login.

Si ves "No DATABASE_URL configured", revisa que no exista un `.env.local` con `NIDO_ENV=production` o
`NEXT_PUBLIC_DEMO_MODE=false`; para la demo puedes borrar ese archivo o copiar `.env.example`.

## Modo demostración

Activo por defecto en local cuando no hay `DATABASE_URL` (o con `NEXT_PUBLIC_DEMO_MODE=true`):

- Todos los datos son ficticios y se identifican como tales (aviso en el sitio, prefijo "Demo" en nombres).
  Los teléfonos, dirección, horarios y precios reales del negocio **no** están cargados.
- En `/login` aparecen botones para entrar con cada rol de prueba: Propietario, Administrador, Cocina,
  Mesero, Caja, Recepción y Editor de contenido.
- Las invitaciones de personal por correo están desactivadas.
- Para reiniciar los datos: detén el servidor y borra `.data/pglite`.
- El modo demostración se rechaza al arrancar si `NIDO_ENV=production`.

## Variables de entorno

Todas están documentadas en [.env.example](.env.example) y en [docs/configuration.md](docs/configuration.md).
Las claves secretas (`DATABASE_URL`, `SUPABASE_SECRET_KEY`, `NIDO_SESSION_SECRET`, `CRON_SECRET`) solo se
leen en el servidor y nunca llevan el prefijo `NEXT_PUBLIC_`.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` | Servidor de desarrollo |
| `pnpm build` / `pnpm start` | Build de producción y servidor |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Comprobación de TypeScript |
| `pnpm test` | Pruebas unitarias y de integración (PGlite) |
| `pnpm test:e2e` | Pruebas end-to-end con Playwright |

Las pruebas de concurrencia necesitan PostgreSQL: `TEST_DATABASE_URL=postgresql://postgres@localhost:5432/postgres pnpm test`.
Ver [docs/testing.md](docs/testing.md).

## Configuración del negocio

Desde `/admin/settings` (rol Propietario): datos y contacto, políticas del playroom, horarios y cierres,
capacidad y tarifas, operación de pedidos y módulos opcionales. Ver [docs/user-guide.md](docs/user-guide.md).

## Despliegue

No se ha desplegado. Los pasos para conectar Supabase, aplicar migraciones, crear el primer propietario y
publicar están en [docs/deployment.md](docs/deployment.md). Requiere autorización expresa del propietario.

## Documentación

- [Arquitectura](docs/architecture.md)
- [Base de datos](docs/database.md)
- [Seguridad y permisos](docs/security.md)
- [Configuración](docs/configuration.md)
- [Despliegue](docs/deployment.md)
- [Manual administrativo](docs/user-guide.md)
- [Pruebas](docs/testing.md)
- [Avance](docs/PROGRESS.md)
- [Decisiones pendientes](docs/pending-decisions.md)

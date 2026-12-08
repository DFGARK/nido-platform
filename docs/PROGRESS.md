# Avance

**Estado (8 de diciembre de 2026): demostración funcional completa.** Todos los módulos confirmados en el
encargo están construidos y conectados entre sí sobre una base PostgreSQL real (PGlite) con datos ficticios.
**No** es todavía un sistema en producción: falta conectar Supabase, cargar la información oficial y la
autorización de despliegue (ver [pending-decisions.md](pending-decisions.md)).

| Nivel | Estado |
| --- | --- |
| Prototipo | superado |
| Demostración funcional | **actual**: todos los flujos funcionan con datos de demostración |
| Sistema integrado | pendiente: Supabase real, Storage, Auth con invitaciones |
| Producción | pendiente: datos oficiales, validación del negocio, autorización |

## Fases

| Fase | Contenido | Estado |
| --- | --- | --- |
| 1. Fundamentos | Next.js, TypeScript estricto, sistema de diseño, i18n ES/EN, configuración, modo demo | ✅ |
| 2. Página pública | inicio, playroom, menú, cumpleaños, eventos, nosotros, contacto, legales, SEO, PWA | ✅ |
| 3. Base de datos y auth | migraciones, RLS, roles y permisos, auditoría, sesión demo y Supabase Auth, datos de prueba | ✅ (Supabase real pendiente) |
| 4. Reservaciones | calendario con cupo real, retenciones, WhatsApp, recepción, administración, concurrencia | ✅ |
| 5. Pedidos | menú editable, modificadores, carrito, QR, sesiones, cocina, meseros, tiempo real | ✅ |
| 6. Administración | panel, mesas y QR, personal y roles, configuración, notificaciones, CMS | ✅ |
| 7. Cumpleaños y eventos | paquetes, cotizador, solicitudes, anticipos, conflictos, bloqueos, talleres | ✅ |
| 8. Operación ampliada | caja/POS, recepción, inventario con recetas, reportes y CSV, promociones y cupones | ✅ |
| 9. Auditoría integral | pruebas unitarias, de integración (RLS, permisos, finanzas, eventos), concurrencia, e2e y accesibilidad | ✅ |
| 10. Preparación para producción | documentación, configuración, migraciones, checklist, guía de despliegue y backups | ✅ (ejecución del despliegue pendiente de autorización) |

## Última auditoría

8 de diciembre de 2026, sobre el commit que incluye este archivo:

- `pnpm lint`: 0 errores, 0 advertencias.
- `pnpm typecheck`: sin errores.
- `pnpm test` con `TEST_DATABASE_URL` (PostgreSQL 16.15): **11 archivos, 82 pruebas, todas aprobadas**
  (incluye 12 solicitudes simultáneas por el último cupo: 1 aceptada, 11 rechazadas).
- `pnpm test:e2e` (Chrome, escritorio y móvil): **36 pruebas aprobadas**, incluidas 26 revisiones WCAG AA
  automáticas.
- `next build`: correcto, sin advertencias; servidor de producción probado con las pruebas e2e públicas e internas.

### Corregido durante la auditoría

- Contraste insuficiente en el pie de página, el texto secundario y la etiqueta "Demo" (WCAG 1.4.3).
- Nombres accesibles que no coincidían con el texto visible: logotipo, selector de idioma y tarjetas de cocina (WCAG 2.5.3).
- Lista de definición con contenido no válido en Contacto; tabla comparativa desplazable sin foco de teclado.
- El build fallaba al intentar pre-renderizar páginas que leen datos en vivo: ahora se generan por solicitud.
- Conexiones inactivas de PostgreSQL que se cerraban podían detener el proceso: ahora se registran.
- La opción "verificación en dos pasos" aparentaba exigirse: ahora indica que se aplicará al conectar Supabase.
- Nueva tarea `/api/cron/expire-holds` para marcar retenciones vencidas (protegida con `CRON_SECRET`).

## Historial

Cada módulo se subió como un commit propio a `main` en el repositorio privado; ver `git log`.

## Siguiente paso

Resolver las preguntas de [pending-decisions.md](pending-decisions.md), en especial la información oficial
del negocio y la creación del proyecto Supabase. Con eso: conectar staging, repetir las pruebas de RLS allí,
validar los flujos con el equipo y preparar el despliegue según [deployment.md](deployment.md).

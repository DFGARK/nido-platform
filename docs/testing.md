# Pruebas

## Cómo ejecutarlas

```bash
pnpm test                 # unitarias + integración en PGlite (≈10 s)
TEST_DATABASE_URL=postgresql://postgres@localhost:5432/postgres pnpm test   # + concurrencia en PostgreSQL real
pnpm test:e2e             # Playwright: compila y levanta un servidor demo propio en el puerto 3100
E2E_BASE_URL=http://localhost:3000 pnpm test:e2e   # contra un servidor ya iniciado
CHROME_PATH=/usr/bin/google-chrome pnpm test:e2e   # usar Chrome instalado en lugar de los navegadores de Playwright
pnpm lint && pnpm typecheck && pnpm build
```

Las pruebas de integración crean una base nueva por archivo (PGlite en una carpeta temporal o una base
`nido_test_*` en el servidor PostgreSQL), aplican todas las migraciones y el seed demo, y la eliminan al
terminar. Nunca tocan `.data/pglite` ni otra base.

## Qué cubren

| Archivo | Cobertura |
| --- | --- |
| `tests/unit/currency.test.ts` | formato y lectura de quetzales, ida y vuelta |
| `tests/unit/csv.test.ts` | inyección de fórmulas (CWE-1236), comillas, BOM, CRLF |
| `tests/unit/text.test.ts` | identificadores URL, textos bilingües y respaldo a español |
| `tests/unit/whatsapp.test.ts` | enlaces `wa.me`, sin número no hay enlace |
| `tests/unit/dates.test.ts` | zona horaria de Guatemala, cambios de mes y año |
| `tests/unit/errors.test.ts` | códigos de error estables, errores inesperados ocultos |
| `tests/integration/rls.test.ts` | anónimo sin acceso a clientes, pedidos, pagos, auditoría, reservas, personal, eventos, caja; borradores ocultos; funciones internas rechazadas; permisos por rol (cocina, mesero, caja, editor, propietario); auditoría y pagos de solo inserción; pedido QR con precio de servidor, precio manipulado, doble envío, token inválido |
| `tests/integration/reservations.test.ts` | sin sobrecupo, retención cuenta y cancelar libera, retención vencida, bloqueo, validaciones, fecha pasada, fuera de horario, consulta pública exige teléfono |
| `tests/integration/finance.test.ts` | sobrepago, pago mixto y parcial, idempotencia, pedido pagado, devoluciones (permiso, motivo, límite), anulación, cierre de caja con diferencia; inventario: stock insuficiente, motivo obligatorio, permiso, entrada |
| `tests/integration/events.test.ts` | solicitud ≠ reserva confirmada, conflicto entre eventos, cancelar libera, transiciones inválidas, anticipos y reembolsos, pagos de solo inserción, anónimo sin acceso |
| `tests/integration/concurrency.test.ts` | **12 solicitudes simultáneas por el último cupo → exactamente 1 aceptada**; doble envío simultáneo → 1 reserva |
| `tests/e2e/public.spec.ts` | sitio ES/EN, aviso demo, menú con precios, reservaciones, 404, QR inválido |
| `tests/e2e/staff.spec.ts` | acceso sin sesión, propietario en reportes, cocina sin acceso a configuración, tablero de cocina |
| `tests/e2e/a11y.spec.ts` | reglas WCAG 2.2 A/AA automáticas (axe) en 9 páginas públicas (escritorio y móvil) y 8 internas |

Además, durante la construcción se usaron los scripts `scripts/e2e-*.mjs` (Playwright con capturas) para
recorrer cada módulo: reserva completa, pedido QR de punta a punta con cocina y servicio en tiempo real,
POS, cotizador, y cada pantalla de administración, revisando la consola sin errores.

## Último resultado

Ver [PROGRESS.md](PROGRESS.md#última-auditoría) para los números de la última ejecución.

## Pendientes y motivos

- **RLS contra Supabase real:** las pruebas usan el mismo SQL sobre PostgreSQL 16/PGlite con un shim de
  `auth`. Repetirlas contra un proyecto de staging cuando exista.
- **Desconexión y reconexión del tiempo real:** verificado manualmente (el cliente reintenta y recarga), sin
  prueba automática.
- **Accesibilidad manual:** lector de pantalla (VoiceOver/NVDA), navegación solo con teclado en todos los
  formularios y zoom al 200 %. axe solo detecta parte de los problemas.
- **Rendimiento:** sin medición Lighthouse/carga en un hosting real.
- **Invitaciones de personal y Supabase Auth:** requieren un proyecto Supabase.
- **Navegadores:** e2e solo en Chromium (escritorio y emulación Pixel 7); falta Safari/iOS real.

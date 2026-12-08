# Despliegue

> **No ejecutar sin autorización del propietario.** Conectar Supabase real, crear cuentas, contratar planes o
> publicar el dominio requiere su aprobación explícita.

## Entornos

| Entorno | Base de datos | Autenticación | Datos |
| --- | --- | --- | --- |
| Local / demo | PGlite (`.data/pglite`) | botones de rol de prueba | ficticios |
| Staging | Proyecto Supabase separado | Supabase Auth | de prueba, nunca reales |
| Producción | Proyecto Supabase propio de NIDO (no compartido con otros proyectos) | Supabase Auth | reales |

## 1. Supabase

1. Crear un proyecto exclusivo para NIDO (región cercana, por ejemplo `us-east-1`).
2. Authentication → URL Configuration: *Site URL* = dominio público; *Redirect URLs* = `https://<dominio>/**`.
3. Desactivar registros públicos (Authentication → Providers → Email → *Allow new users to sign up*: off).
   El personal entra solo por invitación.
4. Copiar URL, clave publicable y clave secreta a las variables del hosting (ver [configuration.md](configuration.md)).

## 2. Migraciones

Con la Supabase CLI enlazada al proyecto:

```bash
supabase link --project-ref <ref>
supabase db push          # aplica supabase/migrations en orden
```

**No** aplicar `supabase/local/00_supabase_shim.sql` ni `supabase/seed/demo.sql` en Supabase.
Antes de cada migración en producción: copia con `pg_dump` (ver [database.md](database.md#copias-de-seguridad)).

## 3. Negocio y primer propietario

En el SQL Editor de Supabase:

```sql
select app.bootstrap_business('nido', 'NIDO Playroom & Coffee');  -- devuelve el id del negocio
```

Invitar al propietario desde Authentication → Users → *Invite user*. Cuando acepte:

```sql
select app.add_staff('<id del negocio>', '<id del usuario>', 'Nombre del propietario', array['owner']);
```

Desde ese momento el propietario invita al resto del equipo en `/admin/staff`.

## 4. Hosting (Next.js)

Cualquier hosting con Node.js 20 (Vercel, Render, Railway, servidor propio):

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Variables mínimas: `NIDO_ENV=production`, `NEXT_PUBLIC_SITE_URL`, `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `NIDO_SESSION_SECRET`, `CRON_SECRET`.
**No** definir `NEXT_PUBLIC_DEMO_MODE` (la app se niega a arrancar si está activo con `NIDO_ENV=production`).

El servidor necesita una conexión que soporte `LISTEN/NOTIFY` para el tiempo real (conexión directa o
*session pooler*; el *transaction pooler* no sirve). En plataformas serverless, las pantallas en tiempo real
funcionan mejor en un servidor Node persistente.

## 5. Checklist antes de producción

- [ ] Autorización escrita del propietario para desplegar.
- [ ] Datos oficiales cargados: dirección, teléfonos, WhatsApp, horarios, precios, políticas (ver pending-decisions).
- [ ] Ningún dato ficticio: el seed demo no se aplicó; revisar `is_demo` en tablas principales.
- [ ] Métodos de pago confirmados; propinas y descuentos según la política del negocio.
- [ ] Textos legales (privacidad, términos) revisados por el negocio.
- [ ] Fotos propias con permisos; ninguna foto de menores identificables.
- [ ] Backups automáticos activos y una restauración de prueba realizada.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` (con `TEST_DATABASE_URL`), `pnpm test:e2e` y `pnpm build` en verde.
- [ ] Pruebas de RLS repetidas contra el proyecto de staging.
- [ ] El negocio validó los flujos: reserva, pedido QR, cocina, caja, cierre de caja, evento.
- [ ] Dominio y HTTPS configurados; `NEXT_PUBLIC_SITE_URL` correcto (los QR dependen de él: imprimirlos al final).

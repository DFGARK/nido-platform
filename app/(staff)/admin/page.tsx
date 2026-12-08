import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { RES_LABEL } from "@/components/staff/labels";
import { Card, Empty, PageHeader, Stat } from "@/components/staff/ui";
import { dashboard } from "@/features/admin/dashboard";
import { dbContext, requireStaff } from "@/lib/auth/session";
import { formatQ } from "@/lib/currency";
import { fmtDate, fmtTime } from "@/lib/dates";
import { tx } from "@/lib/i18n/text";

export const metadata = { title: "Inicio" };


export default async function AdminHome() {
  const s = await requireStaff(undefined, "/admin");
  const d = await dashboard(dbContext(s), s);
  const today = fmtDate(new Date(), "es", { weekday: "long", day: "numeric", month: "long" });
  const diff = d.sales && d.sales.yesterday > 0 ? Math.round(((d.sales.today - d.sales.yesterday) / d.sales.yesterday) * 100) : null;
  return (
    <>
      <PageHeader title={`Hola, ${s.staff.display_name.split(" ")[0]}`} subtitle={<span className="inline-block first-letter:uppercase">{today}</span>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {d.sales && <Stat label="Ventas de hoy" value={formatQ(d.sales.today)} hint={diff === null ? "Sin ventas ayer para comparar" : `${diff >= 0 ? "+" : ""}${diff}% vs. ayer`} href="/admin/reports" />}
        <Stat label="Pedidos activos" value={d.ops.active_orders} hint={d.ops.pending_approval ? `${d.ops.pending_approval} por aprobar` : "Ninguno por aprobar"} href="/admin/orders" tone={d.ops.pending_approval ? "warning" : undefined} />
        <Stat label="Mesas abiertas" value={d.ops.open_tables} hint={d.ops.requests ? `${d.ops.requests} solicitudes de atención` : "Sin solicitudes"} href="/admin/tables" tone={d.ops.requests ? "warning" : undefined} />
        {d.playroom && <Stat label="Playroom ahora" value={`${d.playroom.children}${d.playroom.capacity ? ` / ${d.playroom.capacity}` : ""}`} hint={`niños · ${d.playroom.adults} adultos`} href="/reception" />}
        {d.inquiries !== null && !d.sales && <Stat label="Cotizaciones por atender" value={d.inquiries} href="/admin/events" />}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        {d.res && (
          <Card title="Reservaciones de hoy" className="xl:col-span-2" action={<Link href="/admin/reservations" className="text-sm text-forest underline-offset-4 hover:underline">Ver todas</Link>}>
            {d.res.length === 0 ? <Empty>No hay reservaciones para hoy.</Empty> : (
              <ul className="divide-y divide-line">
                {d.res.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                    <span className="w-20 font-medium tabular-nums">{fmtTime(r.start_at, "es")}</span>
                    <span className="min-w-0 flex-1"><span className="block font-medium">{r.contact_name}</span><span className="text-sm text-muted">{tx(r.type_name, "es")} · {r.children} niños · {r.adults} adultos · {r.code}</span></span>
                    <Badge tone={RES_LABEL[r.status]?.[1]} dot>{RES_LABEL[r.status]?.[0] ?? r.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
        <div className="space-y-6">
          {d.inquiries !== null && d.sales && <Stat label="Cotizaciones de eventos por atender" value={d.inquiries} href="/admin/events" tone={d.inquiries ? "warning" : undefined} />}
          {d.lowStock && (
            <Card title="Inventario bajo" action={<Link href="/admin/inventory" className="text-sm text-forest underline-offset-4 hover:underline">Inventario</Link>}>
              {d.lowStock.length === 0 ? <p className="text-sm text-muted">Todo en niveles normales.</p> : (
                <ul className="space-y-2 text-sm">{d.lowStock.map((i) => <li key={i.name} className="flex justify-between gap-3"><span>{i.name}</span><span className="tabular-nums text-danger">{Number(i.quantity)} / {Number(i.min_quantity)} {i.unit}</span></li>)}</ul>
              )}
            </Card>
          )}
          {d.top && (
            <Card title="Más vendidos (7 días)">
              {d.top.length === 0 ? <p className="text-sm text-muted">Sin ventas registradas.</p> : (
                <ol className="space-y-2 text-sm">{d.top.map((t, i) => <li key={i} className="flex justify-between gap-3"><span>{i + 1}. {tx(t.name, "es")}</span><span className="tabular-nums text-muted">{t.qty}</span></li>)}</ol>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

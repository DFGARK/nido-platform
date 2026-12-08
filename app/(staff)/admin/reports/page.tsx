import Link from "next/link";
import { BarChart } from "@/components/staff/BarChart";
import { Filters } from "@/components/staff/Filters";
import { RES_LABEL, SOURCE_LABEL } from "@/components/staff/labels";
import { Card, PageHeader, Stat, Table, td } from "@/components/staff/ui";
import { buttonClass } from "@/components/ui/Button";
import { can, dbContext, requireStaff } from "@/lib/auth/session";
import { formatQ } from "@/lib/currency";
import { rpc } from "@/lib/db";
import { addDays, fmtDate, localDay } from "@/lib/dates";

export const metadata = { title: "Reportes" };
const isDay = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

type Summary = {
  orders: number; cancelled_orders: number; gross_cents: number; discount_cents: number; net_cents: number; avg_ticket_cents: number; collected_cents: number; tips_cents: number;
  days: { day: string; orders: number; net_cents: number }[]; by_source: Record<string, { orders: number; net_cents: number }>;
  by_method: { method: string; name: string | null; payments: number; amount_cents: number; tips_cents: number }[];
  top_products: { name: string; quantity: number; total_cents: number }[]; by_category: { name: string; quantity: number; total_cents: number }[];
  by_hour: { hour: number; orders: number }[]; reservations: { total: number; children: number; by_status: Record<string, number> }; walk_ins: number;
  events: { inquiries: number; confirmed: number; collected_cents: number };
};

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStaff(["reports.view"], "/admin/reports");
  const sp = await searchParams;
  const today = localDay();
  const to = isDay(sp.to) ?? today;
  let from = isDay(sp.from) ?? addDays(to, -6);
  if (from > to) from = to;
  const r = await rpc<Summary>(dbContext(s), "public.report_summary", [s.staff.business_id, from, to]);
  const n = (v: number) => Number(v);
  // fill missing days so the time axis is continuous
  const span: string[] = []; for (let d = from; d <= to && span.length < 367; d = addDays(d, 1)) span.push(d);
  const days = span.map((d) => ({ key: d, label: fmtDate(`${d}T12:00:00-06:00`, "es", { day: "numeric", month: "short" }), value: n(r.days.find((x) => x.day === d)?.net_cents ?? 0) }));
  const hours = Array.from({ length: 24 }, (_, h) => ({ key: String(h), label: `${h}:00`, value: n(r.by_hour.find((x) => x.hour === h)?.orders ?? 0) })).filter((x, i, a) => a.slice(0, i + 1).some((y) => y.value) && a.slice(i).some((y) => y.value));
  const range = (f: string, t: string) => `?from=${f}&to=${t}`;
  const exp = can(s, "reports.export");
  return (
    <>
      <PageHeader title="Reportes" subtitle={`Del ${fmtDate(`${from}T12:00:00-06:00`, "es", { dateStyle: "medium" })} al ${fmtDate(`${to}T12:00:00-06:00`, "es", { dateStyle: "medium" })}. Montos en quetzales, impuestos incluidos.`}
        actions={exp && <>
          <a href={`/api/staff/reports/sales?from=${from}&to=${to}`} className={buttonClass("secondary", "sm")}>CSV ventas</a>
          <a href={`/api/staff/reports/payments?from=${from}&to=${to}`} className={buttonClass("secondary", "sm")}>CSV pagos</a>
          <a href={`/api/staff/reports/reservations?from=${from}&to=${to}`} className={buttonClass("secondary", "sm")}>CSV reservas</a>
        </>} />
      <div className="mb-2 flex flex-wrap gap-2 text-sm">
        {[["Hoy", today, today], ["7 días", addDays(today, -6), today], ["30 días", addDays(today, -29), today], ["Este mes", `${today.slice(0, 8)}01`, today]].map(([l, f, t]) => (
          <Link key={l} href={range(f, t)} className={`rounded-full border px-3 py-1 ${f === from && t === to ? "border-forest bg-sage/25 text-forest" : "border-line hover:border-forest"}`}>{l}</Link>
        ))}
      </div>
      <Filters fields={[{ name: "from", label: "Desde", type: "date" }, { name: "to", label: "Hasta", type: "date" }]} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Ventas netas" value={formatQ(r.net_cents)} hint={`${n(r.orders)} pedidos · ${n(r.cancelled_orders)} cancelados`} />
        <Stat label="Ticket promedio" value={formatQ(r.avg_ticket_cents)} hint={`Descuentos ${formatQ(r.discount_cents)}`} />
        <Stat label="Cobrado" value={formatQ(r.collected_cents)} hint={`Propinas ${formatQ(r.tips_cents)} (aparte)`} />
        <Stat label="Playroom" value={`${n(r.reservations.children)} niños`} hint={`${n(r.reservations.total)} reservas · ${n(r.walk_ins)} sin cita`} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Ventas netas por día"><BarChart data={days} label="Día" format={formatQ} caption="Ventas netas por día" /></Card>
        <Card title="Pedidos por hora"><BarChart data={hours} label="Hora" format={(v) => `${v} pedidos`} caption="Pedidos por hora del día" /></Card>
        <Card title="Productos más vendidos">
          {r.top_products.length === 0 ? <p className="text-sm text-muted">Sin ventas.</p> : (
            <Table head={["Producto", "Cantidad", "Total"]} className="border-0">
              {r.top_products.map((p) => <tr key={p.name}><td className={td}>{p.name}</td><td className={`${td} text-right tabular-nums`}>{p.quantity}</td><td className={`${td} text-right tabular-nums`}>{formatQ(p.total_cents)}</td></tr>)}
            </Table>
          )}
        </Card>
        <Card title="Por categoría">
          {r.by_category.length === 0 ? <p className="text-sm text-muted">Sin ventas.</p> : (
            <Table head={["Categoría", "Cantidad", "Total"]} className="border-0">
              {r.by_category.map((p) => <tr key={p.name}><td className={td}>{p.name}</td><td className={`${td} text-right tabular-nums`}>{p.quantity}</td><td className={`${td} text-right tabular-nums`}>{formatQ(p.total_cents)}</td></tr>)}
            </Table>
          )}
        </Card>
        <Card title="Cobros por método">
          {r.by_method.length === 0 ? <p className="text-sm text-muted">Sin cobros.</p> : (
            <Table head={["Método", "Cobros", "Monto", "Propinas"]} className="border-0">
              {r.by_method.map((m) => <tr key={m.method}><td className={td}>{m.name ?? m.method}</td><td className={`${td} text-right tabular-nums`}>{m.payments}</td><td className={`${td} text-right tabular-nums`}>{formatQ(m.amount_cents)}</td><td className={`${td} text-right tabular-nums`}>{formatQ(m.tips_cents)}</td></tr>)}
            </Table>
          )}
        </Card>
        <Card title="Por canal">
          <Table head={["Canal", "Pedidos", "Ventas"]} className="border-0">
            {Object.entries(r.by_source).map(([k, v]) => <tr key={k}><td className={td}>{SOURCE_LABEL[k] ?? k}</td><td className={`${td} text-right tabular-nums`}>{v.orders}</td><td className={`${td} text-right tabular-nums`}>{formatQ(v.net_cents)}</td></tr>)}
          </Table>
        </Card>
        <Card title="Reservaciones">
          <ul className="space-y-1 text-sm">{Object.entries(r.reservations.by_status).map(([k, v]) => <li key={k} className="flex justify-between"><span>{RES_LABEL[k]?.[0] ?? k}</span><span className="tabular-nums">{v}</span></li>)}</ul>
          {Object.keys(r.reservations.by_status).length === 0 && <p className="text-sm text-muted">Sin reservaciones.</p>}
        </Card>
        <Card title="Eventos">
          <ul className="space-y-1 text-sm">
            <li className="flex justify-between"><span>Solicitudes recibidas</span><span className="tabular-nums">{r.events.inquiries}</span></li>
            <li className="flex justify-between"><span>Eventos confirmados en el periodo</span><span className="tabular-nums">{r.events.confirmed}</span></li>
            <li className="flex justify-between"><span>Cobrado en eventos</span><span className="tabular-nums">{formatQ(r.events.collected_cents)}</span></li>
          </ul>
        </Card>
      </div>
    </>
  );
}

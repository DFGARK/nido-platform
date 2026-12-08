import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { Filters, Pager } from "@/components/staff/Filters";
import { party, RES_LABEL, SOURCE_LABEL } from "@/components/staff/labels";
import { Empty, PageHeader, Table, td } from "@/components/staff/ui";
import { dayLoad, listReservations, staffBookingTypes } from "@/features/admin/reservations";
import { can, dbContext, requireStaff } from "@/lib/auth/session";
import { formatQ } from "@/lib/currency";
import { addDays, fmtDate, fmtTime, localDay } from "@/lib/dates";

export const metadata = { title: "Reservaciones" };
const isDay = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

export default async function ReservationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStaff("reservations.view", "/admin/reservations");
  const sp = await searchParams;
  const ctx = dbContext(s); const b = s.staff.business_id;
  const today = localDay();
  const from = isDay(sp.from) ?? today;
  const to = isDay(sp.to) ?? addDays(from, 13);
  const stripTo = addDays(from, 13);
  const [{ rows, total, page }, load, types] = await Promise.all([
    listReservations(ctx, b, { from, to: to < from ? from : to, status: sp.status, type: sp.type, q: sp.q, page: Number(sp.page) || 1 }),
    dayLoad(ctx, b, from, stripTo),
    staffBookingTypes(ctx, b),
  ]);
  const manage = can(s, "reservations.manage");
  const days = Array.from({ length: 14 }, (_, i) => addDays(from, i));
  return (
    <>
      <PageHeader title="Reservaciones" subtitle={`Del ${fmtDate(`${from}T12:00:00-06:00`, "es", { dateStyle: "medium" })} al ${fmtDate(`${to}T12:00:00-06:00`, "es", { dateStyle: "medium" })}.`}
        actions={manage && <>
          <Link href="/admin/reservations/blocks" className={buttonClass("secondary")}>Bloqueos y cierres</Link>
          <Link href="/admin/reservations/new" className={buttonClass("primary")}>Nueva reserva</Link>
        </>} />
      <nav aria-label="Carga por día" className="mb-6 grid grid-cols-7 gap-2 lg:grid-cols-14">
        {days.map((d) => {
          const l = load.find((x) => x.day === d);
          const q = new URLSearchParams({ from: d, to: d });
          return (
            <Link key={d} href={`?${q}`} className={`rounded-2xl border p-2 text-center text-xs transition-colors hover:border-forest ${d === from && to === from ? "border-forest bg-sage/20" : "border-line bg-surface"}`}>
              <span className="block text-muted">{fmtDate(`${d}T12:00:00-06:00`, "es", { weekday: "short" })}</span>
              <span className="block font-display text-lg">{Number(d.slice(8))}</span>
              <span className="block tabular-nums">{l ? `${l.reservations} res.` : "—"}</span>
              {l && l.pending > 0 && <span className="block text-warning">{l.pending} pend.</span>}
            </Link>
          );
        })}
      </nav>
      <Filters fields={[
        { name: "from", label: "Desde", type: "date" }, { name: "to", label: "Hasta", type: "date" },
        { name: "status", label: "Estado", type: "select", options: Object.entries(RES_LABEL).filter(([k]) => k !== "draft").map(([k, v]) => [k, v[0]]) },
        { name: "type", label: "Tipo", type: "select", options: types.map((t) => [t.key, t.name]) },
        { name: "q", label: "Código, nombre o teléfono", type: "search" },
      ]} />
      {rows.length === 0 ? <Empty>No hay reservaciones con esos filtros.</Empty> : (
        <Table head={["Fecha", "Hora", "Código", "Cliente", "Tipo", "Personas", "Estado", "Origen", "Estimado"]}>
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-surface-muted/50">
              <td className={td}>{fmtDate(r.start_at, "es", { weekday: "short", day: "numeric", month: "short" })}</td>
              <td className={`${td} whitespace-nowrap`}>{fmtTime(r.start_at, "es")} – {fmtTime(r.end_at, "es")}</td>
              <td className={`${td} whitespace-nowrap`}><Link href={`/admin/reservations/${r.id}`} className="font-medium text-forest underline-offset-4 hover:underline">{r.code}</Link></td>
              <td className={td}>{r.contact_name}<span className="block text-xs text-muted">{r.contact_phone}</span></td>
              <td className={td}>{r.type_name}</td>
              <td className={`${td} whitespace-nowrap`}>{party(r.children, r.adults)}</td>
              <td className={td}><Badge tone={RES_LABEL[r.status]?.[1]} dot>{RES_LABEL[r.status]?.[0] ?? r.status}</Badge></td>
              <td className={td}>{SOURCE_LABEL[r.source] ?? r.source}</td>
              <td className={`${td} text-right tabular-nums`}>{formatQ(r.price_estimate_cents)}</td>
            </tr>
          ))}
        </Table>
      )}
      <Pager page={page} total={total} />
    </>
  );
}

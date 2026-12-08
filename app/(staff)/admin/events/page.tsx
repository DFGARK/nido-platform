import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Filters, Pager } from "@/components/staff/Filters";
import { EVENT_LABEL, party } from "@/components/staff/labels";
import { SubNav } from "@/components/staff/SubNav";
import { EVENT_TABS } from "@/components/staff/events/tabs";
import { Empty, PageHeader, Stat, Table, td } from "@/components/staff/ui";
import { inquiryCounts, listInquiries } from "@/features/admin/events";
import { dbContext, requireStaff } from "@/lib/auth/session";
import { formatQ } from "@/lib/currency";
import { fmtDate } from "@/lib/dates";

export const metadata = { title: "Cumpleaños y eventos" };

export default async function EventsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStaff("events.manage", "/admin/events");
  const sp = await searchParams;
  const ctx = dbContext(s);
  const [{ rows, total, page }, counts] = await Promise.all([
    listInquiries(ctx, s.staff.business_id, { status: sp.status, when: sp.when, q: sp.q, page: Number(sp.page) || 1 }),
    inquiryCounts(ctx, s.staff.business_id),
  ]);
  const n = (k: string) => counts.find((c) => c.status === k)?.n ?? 0;
  return (
    <>
      <PageHeader title="Cumpleaños y eventos" subtitle="Solicitudes de cotización, confirmación con anticipo y preparación." />
      <SubNav items={EVENT_TABS} current="/admin/events" />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Nuevas sin revisar" value={n("received")} href="?status=received" tone={n("received") ? "warning" : undefined} />
        <Stat label="Cotización enviada" value={n("quote_sent")} href="?status=quote_sent" />
        <Stat label="Esperando anticipo" value={n("awaiting_deposit")} href="?status=awaiting_deposit" />
        <Stat label="Confirmados próximos" value={n("confirmed") + n("in_preparation")} href="?status=confirmed" />
      </div>
      <Filters fields={[
        { name: "status", label: "Estado", type: "select", options: Object.entries(EVENT_LABEL).map(([k, v]) => [k, v[0]]) },
        { name: "when", label: "Fecha del evento", type: "select", options: [["past", "Pasados"], ["all", "Todos"]] },
        { name: "q", label: "Código o nombre", type: "search" },
      ]} />
      {rows.length === 0 ? <Empty>No hay solicitudes con esos filtros.</Empty> : (
        <Table head={["Código", "Fecha", "Cliente", "Paquete", "Invitados", "Estado", "Total", "Pagado"]}>
          {rows.map((r) => {
            const totalQ = r.quoted_total_cents ?? r.estimate_cents;
            return (
              <tr key={r.id} className="hover:bg-surface-muted/50">
                <td className={`${td} whitespace-nowrap`}><Link href={`/admin/events/${r.id}`} className="font-medium text-forest underline-offset-4 hover:underline">{r.code}</Link></td>
                <td className={`${td} whitespace-nowrap`}>{fmtDate(r.starts_at, "es", { weekday: "short", day: "numeric", month: "short" })} · {r.start_time}</td>
                <td className={td}>{r.contact_name}<span className="block text-xs text-muted">{r.contact_phone}</span></td>
                <td className={td}>{r.package_name ?? "Personalizado"}</td>
                <td className={td}>{r.guests}<span className="block text-xs text-muted">{party(r.children, r.adults)}</span></td>
                <td className={td}><Badge tone={EVENT_LABEL[r.status]?.[1]} dot>{EVENT_LABEL[r.status]?.[0]}</Badge></td>
                <td className={`${td} text-right tabular-nums`}>{formatQ(totalQ)}{r.quoted_total_cents === null && totalQ !== null && <span className="block text-xs text-muted">estimado</span>}</td>
                <td className={`${td} text-right tabular-nums`}>{formatQ(r.paid_cents)}</td>
              </tr>
            );
          })}
        </Table>
      )}
      <Pager page={page} total={total} />
    </>
  );
}

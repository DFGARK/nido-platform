import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Filters, Pager } from "@/components/staff/Filters";
import { ORDER_LABEL, PAY_LABEL, SOURCE_LABEL } from "@/components/staff/labels";
import { Empty, PageHeader, Table, td } from "@/components/staff/ui";
import { listOrders } from "@/features/admin/orders";
import { dbContext, requireStaff } from "@/lib/auth/session";
import { formatQ } from "@/lib/currency";
import { fmtDateTime } from "@/lib/dates";

export const metadata = { title: "Pedidos" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStaff("orders.view", "/admin/orders");
  const sp = await searchParams;
  const { rows, total, page } = await listOrders(dbContext(s), s.staff.business_id, { status: sp.status, source: sp.source, day: sp.day, q: sp.q, page: Number(sp.page) || 1 });
  return (
    <>
      <PageHeader title="Pedidos" subtitle="Historial completo de pedidos por QR, mesero, caja y mostrador." />
      <Filters fields={[
        { name: "status", label: "Estado", type: "select", options: Object.entries(ORDER_LABEL).map(([k, v]) => [k, v[0]]) },
        { name: "source", label: "Origen", type: "select", options: [["qr", "QR"], ["staff", "Mesero"], ["pos", "Caja"]] },
        { name: "day", label: "Fecha", type: "date" },
        { name: "q", label: "Código o mesa", type: "search" },
      ]} />
      {rows.length === 0 ? <Empty>No hay pedidos con esos filtros.</Empty> : (
        <Table head={["Código", "Fecha", "Mesa", "Origen", "Estado", "Pago", "Total"]}>
          {rows.map((o) => (
            <tr key={o.id} className="hover:bg-surface-muted/50">
              <td className={td}><Link href={`/admin/orders/${o.id}`} className="font-medium text-forest underline-offset-4 hover:underline">{o.code}</Link></td>
              <td className={td}>{fmtDateTime(o.created_at, "es")}</td>
              <td className={td}>{o.table_label ?? "—"}</td>
              <td className={td}>{SOURCE_LABEL[o.source] ?? o.source}</td>
              <td className={td}><Badge tone={ORDER_LABEL[o.status]?.[1]} dot>{ORDER_LABEL[o.status]?.[0]}</Badge></td>
              <td className={td}><Badge tone={PAY_LABEL[o.payment_status]?.[1]}>{PAY_LABEL[o.payment_status]?.[0]}</Badge></td>
              <td className={`${td} text-right tabular-nums`}>{formatQ(o.total_cents)}</td>
            </tr>
          ))}
        </Table>
      )}
      <Pager page={page} total={total} />
    </>
  );
}

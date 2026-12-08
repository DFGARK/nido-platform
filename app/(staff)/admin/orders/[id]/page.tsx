import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { OrderAdminActions } from "@/components/staff/OrderAdminActions";
import { ORDER_LABEL, PAY_LABEL, SOURCE_LABEL } from "@/components/staff/labels";
import { Card, PageHeader } from "@/components/staff/ui";
import { getOrder } from "@/features/admin/orders";
import { can, dbContext, requireStaff } from "@/lib/auth/session";
import { formatQ } from "@/lib/currency";
import { fmtDateTime } from "@/lib/dates";
import { tx } from "@/lib/i18n/text";

export const metadata = { title: "Pedido" };
const ITEM: Record<string, string> = { pending: "En espera", preparing: "Preparando", ready: "Listo", delivered: "Entregado", cancelled: "Cancelado" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const s = await requireStaff("orders.view", `/admin/orders/${id}`);
  const o = await getOrder(dbContext(s), s.staff.business_id, id);
  if (!o) notFound();
  const label = (k: string) => ORDER_LABEL[k]?.[0] ?? ITEM[k] ?? k;
  return (
    <>
      <PageHeader back={{ href: "/admin/orders", label: "Pedidos" }} title={`Pedido ${o.code}`}
        subtitle={`${fmtDateTime(o.created_at, "es")} · ${o.table_label ? `Mesa ${o.table_label}` : "Mostrador"} · ${SOURCE_LABEL[o.source] ?? o.source}`}
        actions={<><Badge tone={ORDER_LABEL[o.status]?.[1]} dot>{ORDER_LABEL[o.status]?.[0]}</Badge><Badge tone={PAY_LABEL[o.payment_status]?.[1]}>{PAY_LABEL[o.payment_status]?.[0]}</Badge></>} />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Productos" className="xl:col-span-2">
          <ul className="divide-y divide-line">
            {o.lines.map((l) => (
              <li key={l.id} className="flex items-start justify-between gap-3 py-3">
                <div className={l.status === "cancelled" ? "text-muted line-through" : ""}>
                  <p className="font-medium">{l.quantity}× {tx(l.name, "es")}</p>
                  {l.modifiers.length > 0 && <p className="text-sm text-muted">{l.modifiers.map((m) => tx(m, "es")).join(", ")}</p>}
                  {l.notes && <p className="text-sm">“{l.notes}”</p>}
                  {l.cancel_reason && <p className="text-sm text-danger no-underline">Motivo: {l.cancel_reason}</p>}
                </div>
                <div className="text-right text-sm"><p className="tabular-nums">{formatQ(l.line_total_cents)}</p><p className="text-muted">{ITEM[l.status]}</p></div>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatQ(o.subtotal_cents)}</dd></div>
            {o.discount_cents > 0 && <div className="flex justify-between text-forest"><dt>Descuento</dt><dd>-{formatQ(o.discount_cents)}</dd></div>}
            <div className="flex justify-between font-display text-xl"><dt>Total</dt><dd>{formatQ(o.total_cents)}</dd></div>
            <div className="flex justify-between text-muted"><dt>Pagado</dt><dd>{formatQ(o.paid_cents)}</dd></div>
          </dl>
          {o.notes && <p className="mt-3 rounded-xl bg-[#fbf1dc] p-3 text-sm">Nota del cliente: {o.notes}</p>}
          {o.cancel_reason && <p className="mt-3 rounded-xl bg-[#f6e1de] p-3 text-sm text-danger">Cancelado: {o.cancel_reason}</p>}
        </Card>
        <div className="space-y-6">
          {can(s, "orders.manage") && <Card title="Acciones"><OrderAdminActions orderId={o.id} status={o.status} paid={o.paid_cents}
            lines={o.lines.map((l) => ({ id: l.id, label: `${l.quantity}× ${tx(l.name, "es")}`, status: l.status }))} /></Card>}
          <Card title="Pagos">
            {o.payments.length === 0 ? <p className="text-sm text-muted">Sin pagos.</p> : (
              <ul className="space-y-1 text-sm">{o.payments.map((p, i) => <li key={i} className="flex justify-between gap-2"><span>{p.code} · {p.method_key}{p.status === "voided" ? " (anulado)" : ""}</span><span className="tabular-nums">{formatQ(p.amount_cents)}</span></li>)}</ul>
            )}
          </Card>
          <Card title="Historial">
            <ol className="space-y-2 text-sm">
              {o.history.map((h, i) => (
                <li key={i}><span className="text-muted">{fmtDateTime(h.created_at, "es")}</span> · {h.item ? `${tx(h.item, "es")}: ` : ""}{h.from_status ? `${label(h.from_status)} → ` : ""}{label(h.to_status)}
                  {h.actor && <span className="text-muted"> · {h.actor}</span>}{h.reason && <span className="block text-danger">Motivo: {h.reason}</span>}</li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}

import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { EVENT_LABEL, party } from "@/components/staff/labels";
import { InquiryPanel } from "@/components/staff/events/InquiryPanel";
import { Card, PageHeader } from "@/components/staff/ui";
import { getInquiry } from "@/features/admin/events";
import { can, dbContext, requireStaff } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { formatQ } from "@/lib/currency";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/dates";

export const metadata = { title: "Solicitud de evento" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KIND: Record<string, string> = { package: "Paquete", extra: "Extra", extra_children: "Niños adicionales", extra_adults: "Adultos adicionales", custom: "Otro", discount: "Descuento" };

export default async function InquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireStaff("events.manage", `/admin/events/${id}`);
  if (!UUID.test(id)) notFound();
  const ctx = dbContext(s);
  const [{ inquiry: i, staff, conflicts }, methods] = await Promise.all([
    getInquiry(ctx, s.staff.business_id, id),
    query<{ key: string; name: string }>(ctx, "select key, name->>'es' as name from public.payment_methods where business_id = $1 and active order by sort_order", [s.staff.business_id]),
  ]);
  if (!i) notFound();
  const row = (k: string, v: React.ReactNode) => <div className="flex justify-between gap-4 py-2"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>;
  const itemsTotal = i.items.reduce((a, x) => a + Number(x.total_cents), 0);
  return (
    <>
      <PageHeader back={{ href: "/admin/events", label: "Cumpleaños y eventos" }} title={`Evento ${i.code}`}
        subtitle={<span className="flex flex-wrap items-center gap-2"><Badge tone={EVENT_LABEL[i.status]?.[1]} dot>{EVENT_LABEL[i.status]?.[0]}</Badge>{i.package_name ?? "Personalizado"}{i.is_demo && <Badge tone="warning">Demostración</Badge>}</span>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="space-y-6">
          <Card title="Evento">
            <dl className="divide-y divide-line text-sm">
              {row("Fecha", fmtDate(i.starts_at, "es", { dateStyle: "full" }))}
              {row("Horario", `${fmtTime(i.starts_at, "es")} – ${fmtTime(i.ends_at, "es")}`)}
              {row("Invitados", `${i.guests} (${party(i.children, i.adults)})`)}
              {row("Espacios que bloquea", i.blocks_names ?? (i.blocks_resource_keys.join(", ") || "—"))}
              {row("Decoración", i.decoration_notes ?? "—")}
              {row("Notas del cliente", i.notes ?? "—")}
              {i.cancel_reason && row("Motivo de cancelación", i.cancel_reason)}
            </dl>
          </Card>
          <Card title="Contacto">
            <dl className="divide-y divide-line text-sm">
              {row("Nombre", i.contact_name)}
              {row("Teléfono", <a className="text-forest underline" href={`tel:${i.contact_phone.replace(/[^\d+]/g, "")}`}>{i.contact_phone}</a>)}
              {row("Correo", i.contact_email ?? "—")}
              {row("Recibida", fmtDateTime(i.created_at, "es"))}
            </dl>
          </Card>
          <Card title="Cotización estimada (al momento de la solicitud)">
            {i.items.length === 0 ? <p className="text-sm text-muted">Sin precios configurados: requiere cotización manual.</p> : (
              <table className="w-full text-sm">
                <tbody className="divide-y divide-line">
                  {i.items.map((x, n) => (
                    <tr key={n}><td className="py-2">{x.label?.es ?? KIND[x.kind]}<span className="block text-xs text-muted">{KIND[x.kind]}{x.quantity > 1 ? ` · ${x.quantity} × ${formatQ(x.unit_cents)}` : ""}</span></td>
                      <td className="py-2 text-right tabular-nums">{formatQ(x.total_cents)}</td></tr>
                  ))}
                  <tr className="font-medium"><td className="py-2">Total estimado</td><td className="py-2 text-right tabular-nums">{formatQ(itemsTotal)}</td></tr>
                </tbody>
              </table>
            )}
          </Card>
          <Card title="Historial">
            <ol className="space-y-3 text-sm">
              {i.history.map((h, n) => (
                <li key={n} className="border-l-2 border-line pl-3">
                  <p>{h.from_status ? `${EVENT_LABEL[h.from_status]?.[0] ?? h.from_status} → ` : ""}{EVENT_LABEL[h.to_status]?.[0] ?? h.to_status}</p>
                  <p className="text-xs text-muted">{fmtDateTime(h.created_at, "es")}{h.actor ? ` · ${h.actor}` : ""}{h.reason ? ` · ${h.reason}` : ""}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
        <InquiryPanel i={{ id: i.id, code: i.code, status: i.status, contact_name: i.contact_name, contact_phone: i.contact_phone, estimate_cents: i.estimate_cents,
          quoted_total_cents: i.quoted_total_cents, deposit_required_cents: i.deposit_required_cents, paid_cents: i.paid_cents, internal_notes: i.internal_notes,
          assigned_staff_id: i.assigned_staff_id, payments: i.payments, tasks: i.tasks, event_date: i.event_date, start_time: i.start_time }}
          conflicts={conflicts} staff={staff} methods={methods} canPay={can(s, "payments.register")} />
      </div>
    </>
  );
}

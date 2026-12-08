import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { party, RES_LABEL, SOURCE_LABEL } from "@/components/staff/labels";
import { ReservationActions } from "@/components/staff/reservations/ReservationActions";
import { Card, PageHeader } from "@/components/staff/ui";
import { getReservation } from "@/features/admin/reservations";
import { can, dbContext, requireStaff } from "@/lib/auth/session";
import { formatQ } from "@/lib/currency";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/dates";

export const metadata = { title: "Reservación" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ReservationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireStaff("reservations.view", `/admin/reservations/${id}`);
  if (!UUID.test(id)) notFound();
  const r = await getReservation(dbContext(s), s.staff.business_id, id);
  if (!r) notFound();
  const row = (k: string, v: React.ReactNode) => <div className="flex justify-between gap-4 py-2"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>;
  return (
    <>
      <PageHeader back={{ href: "/admin/reservations", label: "Reservaciones" }} title={`Reserva ${r.code}`}
        subtitle={<span className="flex flex-wrap items-center gap-2"><Badge tone={RES_LABEL[r.status]?.[1]} dot>{RES_LABEL[r.status]?.[0]}</Badge>{r.type_name}{r.is_demo && <Badge tone="warning">Demostración</Badge>}</span>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card title="Detalle">
            <dl className="divide-y divide-line text-sm">
              {row("Fecha", fmtDate(r.start_at, "es", { dateStyle: "full" }))}
              {row("Horario", `${fmtTime(r.start_at, "es")} – ${fmtTime(r.end_at, "es")}`)}
              {row("Espacio", r.resource_name)}
              {row("Personas", party(r.children, r.adults))}
              {row("Estimado", formatQ(r.price_estimate_cents))}
              {row("Origen", SOURCE_LABEL[r.source] ?? r.source)}
              {r.hold_expires_at && r.status === "pending" && row("Retención hasta", fmtDateTime(r.hold_expires_at, "es"))}
              {row("Creada", fmtDateTime(r.created_at, "es"))}
              {r.confirmed_at && row("Confirmada", fmtDateTime(r.confirmed_at, "es"))}
              {r.whatsapp_opened_at && row("WhatsApp abierto por el cliente", <span title="Solo indica que abrió el enlace, no que envió un mensaje.">{fmtDateTime(r.whatsapp_opened_at, "es")}</span>)}
              {r.cancel_reason && row("Motivo", r.cancel_reason)}
            </dl>
          </Card>
          <Card title="Contacto">
            <dl className="divide-y divide-line text-sm">
              {row("Nombre", r.contact_name)}
              {row("Teléfono", <a className="text-forest underline" href={`tel:${r.contact_phone.replace(/[^\d+]/g, "")}`}>{r.contact_phone}</a>)}
              {row("Correo", r.contact_email ?? "—")}
              {row("Notas", r.notes ?? "—")}
            </dl>
          </Card>
          <Card title="Historial">
            <ol className="space-y-3 text-sm">
              {r.history.map((h, i) => (
                <li key={i} className="border-l-2 border-line pl-3">
                  <p>{h.from_status && h.from_status !== h.to_status ? `${RES_LABEL[h.from_status]?.[0] ?? h.from_status} → ` : ""}{RES_LABEL[h.to_status]?.[0] ?? h.to_status}
                    {h.from_status === h.to_status && " (cambio de horario)"}</p>
                  <p className="text-xs text-muted">{fmtDateTime(h.created_at, "es")}{h.actor ? ` · ${h.actor}` : ""}{h.reason && h.reason !== "rescheduled" ? ` · ${h.reason}` : ""}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
        <ReservationActions r={{ id: r.id, code: r.code, status: r.status, start_at: r.start_at, end_at: r.end_at, children: r.children, adults: r.adults,
          contact_name: r.contact_name, contact_phone: r.contact_phone, durations: r.durations }}
          manage={can(s, "reservations.manage")} operate={can(s, "reception.operate")} />
      </div>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { CustomerForm } from "@/components/staff/CustomerForm";
import { EVENT_LABEL, RES_LABEL } from "@/components/staff/labels";
import { Card, PageHeader } from "@/components/staff/ui";
import { getCustomer } from "@/features/admin/customers";
import { can, dbContext, requireStaff } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/dates";
import { whatsappLink } from "@/lib/integrations/whatsapp";

export const metadata = { title: "Cliente" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONSENT: Record<string, string> = { policies: "Políticas del establecimiento", privacy: "Aviso de privacidad", marketing: "Promociones" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireStaff("customers.view", `/admin/customers/${id}`);
  if (!UUID.test(id)) notFound();
  const c = await getCustomer(dbContext(s), s.staff.business_id, id);
  if (!c) notFound();
  const wa = whatsappLink(c.phone, `Hola ${c.full_name.split(" ")[0]}, te escribimos de Nido.`);
  return (
    <>
      <PageHeader back={{ href: "/admin/customers", label: "Clientes" }} title={c.full_name}
        subtitle={<span className="flex flex-wrap items-center gap-2">Cliente desde {fmtDateTime(c.created_at, "es")}{c.is_demo && <Badge tone="warning">Demostración</Badge>}</span>}
        actions={wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-full bg-sage/30 px-5 py-2.5 text-forest hover:bg-sage/45">WhatsApp</a>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card title="Historial">
            {c.history.length === 0 ? <p className="text-sm text-muted">Sin reservas ni eventos.</p> : (
              <ul className="divide-y divide-line text-sm">
                {c.history.map((h) => {
                  const L = h.kind === "reservation" ? RES_LABEL : EVENT_LABEL;
                  return (
                    <li key={h.id} className="flex flex-wrap items-center gap-3 py-2">
                      <Link href={h.kind === "reservation" ? `/admin/reservations/${h.id}` : `/admin/events/${h.id}`} className="font-medium text-forest underline-offset-4 hover:underline">{h.code}</Link>
                      <span className="flex-1">{h.detail} · {fmtDateTime(h.at, "es")}</span>
                      <Badge tone={L[h.status]?.[1]}>{L[h.status]?.[0] ?? h.status}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card title="Consentimientos">
            {c.consents.length === 0 ? <p className="text-sm text-muted">Sin registros.</p> : (
              <ul className="space-y-1 text-sm">{c.consents.map((k, n) => <li key={n}>{CONSENT[k.kind] ?? k.kind}: {k.granted ? "aceptado" : "rechazado"}{k.version ? ` (versión ${k.version})` : ""} · {fmtDateTime(k.created_at, "es")}</li>)}</ul>
            )}
          </Card>
        </div>
        <CustomerForm c={{ id: c.id, full_name: c.full_name, phone: c.phone, email: c.email, admin_notes: c.admin_notes, marketing_consent: c.marketing_consent }} manage={can(s, "customers.manage")} />
      </div>
    </>
  );
}

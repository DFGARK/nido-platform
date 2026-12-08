import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Filters, Pager } from "@/components/staff/Filters";
import { Empty, PageHeader, Table, td } from "@/components/staff/ui";
import { listCustomers } from "@/features/admin/customers";
import { dbContext, requireStaff } from "@/lib/auth/session";
import { fmtDate } from "@/lib/dates";

export const metadata = { title: "Clientes" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStaff("customers.view", "/admin/customers");
  const sp = await searchParams;
  const { rows, total, page } = await listCustomers(dbContext(s), s.staff.business_id, { q: sp.q, consent: sp.consent, page: Number(sp.page) || 1 });
  return (
    <>
      <PageHeader title="Clientes" subtitle="Se crean al reservar o solicitar un evento. Solo personal autorizado ve estos datos; úsalos solo para atender al cliente." />
      <Filters fields={[
        { name: "q", label: "Nombre, teléfono o correo", type: "search" },
        { name: "consent", label: "Acepta promociones", type: "select", options: [["yes", "Sí"], ["no", "No"]] },
      ]} />
      {rows.length === 0 ? <Empty>No hay clientes con esos filtros.</Empty> : (
        <Table head={["Cliente", "Teléfono", "Correo", "Reservas", "Eventos", "Última visita", "Promociones"]}>
          {rows.map((c) => (
            <tr key={c.id} className="hover:bg-surface-muted/50">
              <td className={td}><Link href={`/admin/customers/${c.id}`} className="font-medium text-forest underline-offset-4 hover:underline">{c.full_name}</Link>{c.is_demo && <span className="ml-2"><Badge tone="warning">Demo</Badge></span>}</td>
              <td className={td}>{c.phone ?? "—"}</td>
              <td className={td}>{c.email ?? "—"}</td>
              <td className={`${td} tabular-nums`}>{c.reservations}</td>
              <td className={`${td} tabular-nums`}>{c.events}</td>
              <td className={td}>{c.last_visit ? fmtDate(c.last_visit, "es", { dateStyle: "medium" }) : "—"}</td>
              <td className={td}>{c.marketing_consent ? <Badge tone="success">Sí</Badge> : <Badge>No</Badge>}</td>
            </tr>
          ))}
        </Table>
      )}
      <Pager page={page} total={total} />
    </>
  );
}

import { Filters, Pager } from "@/components/staff/Filters";
import { Empty, PageHeader, Table, td } from "@/components/staff/ui";
import { dbContext, requireStaff } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";

export const metadata = { title: "Auditoría" };

const MODULES: [string, string][] = [["order", "Pedidos"], ["payment", "Pagos"], ["cash", "Caja"], ["reservation", "Reservaciones"], ["event", "Eventos"], ["product", "Menú"],
  ["inventory", "Inventario"], ["staff", "Personal"], ["settings", "Configuración"], ["config", "Horarios y capacidad"], ["content", "Sitio web"], ["availability", "Bloqueos"], ["auth", "Accesos"]];

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStaff("audit.view", "/admin/audit");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const rows = await query<{ id: number; created_at: string; actor_label: string | null; action: string; entity_type: string; entity_id: string | null; changes: unknown; reason: string | null; total: number }>(dbContext(s), `
    select id, created_at, actor_label, action, entity_type, entity_id, changes, reason, count(*) over()::int as total
    from public.audit_logs where business_id = $1
      and ($2::text is null or action like $2 || '%') and ($3::date is null or (created_at at time zone 'America/Guatemala')::date = $3::date)
      and ($4::text is null or actor_label ilike '%' || $4 || '%' or entity_id ilike '%' || $4 || '%' or reason ilike '%' || $4 || '%')
    order by created_at desc limit 50 offset $5`, [s.staff.business_id, sp.module || null, sp.day || null, sp.q?.trim() || null, (page - 1) * 50]);
  return (
    <>
      <PageHeader title="Auditoría" subtitle="Registro inalterable de acciones sensibles: cobros, anulaciones, descuentos, cambios de precio, permisos y configuración." />
      <Filters fields={[
        { name: "module", label: "Módulo", type: "select", options: MODULES },
        { name: "day", label: "Fecha", type: "date" },
        { name: "q", label: "Persona, motivo o id", type: "search" },
      ]} />
      {rows.length === 0 ? <Empty>Sin registros con esos filtros.</Empty> : (
        <Table head={["Fecha", "Quién", "Acción", "Registro", "Motivo", "Detalle"]}>
          {rows.map((r) => (
            <tr key={r.id} className="align-top">
              <td className={`${td} whitespace-nowrap`}>{fmtDateTime(r.created_at, "es")}</td>
              <td className={td}>{r.actor_label ?? "—"}</td>
              <td className={td}><code className="text-xs">{r.action}</code></td>
              <td className={td}><span className="text-xs text-muted">{r.entity_type}</span><span className="block max-w-40 truncate text-xs">{r.entity_id}</span></td>
              <td className={td}>{r.reason ?? "—"}</td>
              <td className={td}>{r.changes ? (
                <details><summary className="cursor-pointer text-xs text-forest">Ver</summary>
                  <pre className="mt-1 max-h-60 max-w-md overflow-auto whitespace-pre-wrap rounded-lg bg-surface-muted p-2 text-xs">{JSON.stringify(r.changes, null, 2)}</pre></details>) : "—"}</td>
            </tr>
          ))}
        </Table>
      )}
      <Pager page={page} total={rows[0]?.total ?? 0} />
    </>
  );
}

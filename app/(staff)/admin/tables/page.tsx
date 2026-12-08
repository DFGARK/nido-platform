import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { TablesManager } from "@/components/staff/TablesManager";
import { PageHeader } from "@/components/staff/ui";
import { can, dbContext, requireStaff } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { tableUrl } from "@/lib/qr";

export const metadata = { title: "Mesas y QR" };

export default async function TablesPage() {
  const s = await requireStaff(["tables.operate", "tables.manage"], "/admin/tables");
  const ctx = dbContext(s);
  const [tables, areas] = await Promise.all([
    query<{ id: string; label: string; capacity: number; area_id: string | null; active: boolean; service_status: string; public_token: string; token_rotated_at: string; open: boolean }>(ctx, `
      select t.id, t.label, t.capacity, t.area_id, t.active, t.service_status, t.public_token, t.token_rotated_at,
        exists (select 1 from public.table_sessions s where s.table_id = t.id and s.status = 'open') as open
      from public.dining_tables t where t.business_id = $1 and t.kind = 'table' order by length(t.label), t.label`, [s.staff.business_id]),
    query<{ id: string; name: string }>(ctx, "select id, name->>'es' as name from public.dining_areas where business_id = $1 and active order by sort_order", [s.staff.business_id]),
  ]);
  const manage = can(s, "tables.manage");
  return (
    <>
      <PageHeader title="Mesas y códigos QR" subtitle="Cada mesa tiene un enlace seguro e impredecible. Si un QR se filtra, genera uno nuevo."
        actions={<Link href="/admin/tables/print" className={buttonClass("secondary")}>Imprimir hoja de QR</Link>} />
      <TablesManager tables={tables.map((t) => ({ ...t, url: tableUrl(t.public_token), public_token: undefined }))} areas={areas} manage={manage} />
    </>
  );
}

import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Pager } from "@/components/staff/Filters";
import { INV_KIND } from "@/components/staff/labels";
import { InventoryManager } from "@/components/staff/inventory/InventoryManager";
import { RecipesEditor } from "@/components/staff/inventory/RecipesEditor";
import { SubNav } from "@/components/staff/SubNav";
import { Empty, PageHeader, Table, td } from "@/components/staff/ui";
import { inventoryData, listMovements, listRecipes } from "@/features/admin/inventory";
import { can, dbContext, requireStaff } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/dates";

export const metadata = { title: "Inventario" };
const TABS = [
  { href: "/admin/inventory", label: "Existencias" },
  { href: "/admin/inventory?tab=movements", label: "Movimientos" },
  { href: "/admin/inventory?tab=recipes", label: "Recetas" },
];

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStaff(["inventory.view", "inventory.manage"], "/admin/inventory");
  const sp = await searchParams;
  const tab = sp.tab === "movements" || sp.tab === "recipes" ? sp.tab : "items";
  const ctx = dbContext(s); const b = s.staff.business_id;
  const manage = can(s, "inventory.manage");
  const data = await inventoryData(ctx, b);
  const flags = (
    <p className="mb-4 flex flex-wrap gap-2 text-sm">
      <Badge tone={data.basic ? "success" : "neutral"}>Descuento por producto: {data.basic ? "activo" : "inactivo"}</Badge>
      <Badge tone={data.advanced ? "success" : "neutral"}>Descuento por receta: {data.advanced ? "activo" : "inactivo"}</Badge>
      <Link className="text-forest underline" href="/admin/settings">Cambiar en Configuración</Link>
    </p>
  );
  let body: React.ReactNode;
  if (tab === "movements") {
    const page = Math.max(1, Number(sp.page) || 1);
    const { rows, total } = await listMovements(ctx, b, page);
    body = rows.length === 0 ? <Empty>Aún no hay movimientos.</Empty> : (
      <>
        <Table head={["Fecha", "Insumo o producto", "Tipo", "Cantidad", "Motivo", "Por"]}>
          {rows.map((m) => (
            <tr key={m.id}>
              <td className={`${td} whitespace-nowrap`}>{fmtDateTime(m.created_at, "es")}</td>
              <td className={td}>{m.target}</td>
              <td className={td}>{INV_KIND[m.kind] ?? m.kind}</td>
              <td className={`${td} text-right tabular-nums ${m.quantity < 0 ? "text-danger" : "text-success"}`}>{m.quantity > 0 ? "+" : ""}{m.quantity} {m.unit ?? ""}</td>
              <td className={td}>{m.order_code ? `Pedido ${m.order_code}` : m.reason ?? "—"}</td>
              <td className={td}>{m.actor ?? (m.order_code ? "Automático" : "—")}</td>
            </tr>
          ))}
        </Table>
        <Pager page={page} total={total} per={100} />
      </>
    );
  } else if (tab === "recipes") {
    body = <RecipesEditor recipes={await listRecipes(ctx, b)} items={data.items.filter((i) => i.active)} manage={manage} />;
  } else {
    body = <InventoryManager items={data.items} products={data.products} suppliers={data.suppliers} manage={manage} />;
  }
  return (
    <>
      <PageHeader title="Inventario" subtitle="Existencias, compras, mermas y recetas. Cada movimiento queda registrado y no se puede borrar." />
      <SubNav items={TABS} current={tab === "items" ? "/admin/inventory" : `/admin/inventory?tab=${tab}`} />
      {flags}
      {body}
    </>
  );
}

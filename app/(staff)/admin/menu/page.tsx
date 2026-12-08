import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { Filters } from "@/components/staff/Filters";
import { MenuBoard } from "@/components/staff/menu/MenuBoard";
import { PageHeader } from "@/components/staff/ui";
import { listMenu } from "@/features/admin/menu";
import { can, dbContext, requireStaff } from "@/lib/auth/session";

export const metadata = { title: "Menú" };

export default async function MenuAdminPage({ searchParams }: PageProps<"/admin/menu">) {
  const s = await requireStaff(["menu.manage", "menu.availability"], "/admin/menu");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const { categories, products } = await listMenu(dbContext(s), s.staff.business_id, q);
  const manage = can(s, "menu.manage");
  return (
    <>
      <PageHeader title="Menú" subtitle="Categorías, productos, precios y disponibilidad. Los cambios se ven al instante en el menú público y en las mesas."
        actions={manage && <>
          <Link href="/admin/menu/modifiers" className={buttonClass("secondary")}>Variantes y extras</Link>
          <Link href="/admin/menu/products/new" className={buttonClass("primary")}>Nuevo producto</Link>
        </>} />
      <Filters fields={[{ name: "q", label: "Buscar producto", type: "search" }]} />
      <MenuBoard categories={categories} products={products} manage={manage} />
    </>
  );
}

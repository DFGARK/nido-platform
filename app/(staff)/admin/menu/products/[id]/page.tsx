import { notFound } from "next/navigation";
import { ProductEditor } from "@/components/staff/menu/ProductEditor";
import { PageHeader } from "@/components/staff/ui";
import { getProductEditor } from "@/features/admin/menu";
import { dbContext, requireStaff } from "@/lib/auth/session";

export const metadata = { title: "Producto" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ProductPage({ params }: PageProps<"/admin/menu/products/[id]">) {
  const { id } = await params;
  const s = await requireStaff("menu.manage", `/admin/menu/products/${id}`);
  if (id !== "new" && !UUID.test(id)) notFound();
  const data = await getProductEditor(dbContext(s), s.staff.business_id, id === "new" ? null : id);
  if (id !== "new" && !data.product) notFound();
  return (
    <>
      <PageHeader back={{ href: "/admin/menu", label: "Menú" }} title={data.product ? data.product.name.es : "Nuevo producto"}
        subtitle={data.product?.is_demo ? "Producto de demostración: nombre y precio son ficticios." : undefined} />
      <ProductEditor data={data} />
    </>
  );
}

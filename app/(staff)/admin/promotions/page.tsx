import { PromotionsManager } from "@/components/staff/PromotionsManager";
import { PageHeader } from "@/components/staff/ui";
import { listPromotions } from "@/features/admin/promotions";
import { dbContext, requireStaff } from "@/lib/auth/session";

export const metadata = { title: "Promociones" };

export default async function PromotionsPage() {
  const s = await requireStaff("promotions.manage", "/admin/promotions");
  const data = await listPromotions(dbContext(s), s.staff.business_id);
  return (
    <>
      <PageHeader title="Promociones y cupones" subtitle="Define descuentos con vigencia y límite de usos. En caja se aplican al registrar un descuento; nunca se publican sin que los actives." />
      <PromotionsManager {...data} />
    </>
  );
}

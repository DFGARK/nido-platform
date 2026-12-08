import { KitchenBoard } from "@/components/kitchen/KitchenBoard";
import { requireStaff, dbContext } from "@/lib/auth/session";
import { activeOrders, stations } from "@/features/staff/orders";

export const metadata = { title: "Cocina" };

export default async function KitchenPage() {
  const s = await requireStaff(["kitchen.operate", "orders.manage"], "/kitchen");
  const ctx = dbContext(s);
  const [orders, st] = await Promise.all([
    activeOrders(ctx, s.staff.business_id, { statuses: ["new", "accepted", "in_preparation", "ready"] }),
    stations(ctx, s.staff.business_id),
  ]);
  return <KitchenBoard initial={orders} stations={st} staffName={s.staff.display_name} isDemo={s.staff.is_demo} />;
}

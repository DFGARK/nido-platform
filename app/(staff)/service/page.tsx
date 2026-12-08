import { ServiceBoard } from "@/components/service/ServiceBoard";
import { activeOrders } from "@/features/staff/orders";
import { pendingRequests, serviceTables } from "@/features/staff/service";
import { can, dbContext, requireStaff } from "@/lib/auth/session";

export const metadata = { title: "Servicio" };

export default async function ServicePage() {
  const s = await requireStaff(["orders.serve", "tables.operate"], "/service");
  const ctx = dbContext(s);
  const [tables, requests, orders] = await Promise.all([
    serviceTables(ctx, s.staff.business_id), pendingRequests(ctx, s.staff.business_id),
    activeOrders(ctx, s.staff.business_id, { statuses: ["pending_acceptance", "new", "accepted", "in_preparation", "ready"] }),
  ]);
  return <ServiceBoard initial={{ tables, requests, orders }} staffName={s.staff.display_name} isDemo={s.staff.is_demo}
    canManage={can(s, "orders.manage")} canPos={can(s, "payments.register")} />;
}

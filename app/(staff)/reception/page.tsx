import { ReceptionBoard } from "@/components/reception/ReceptionBoard";
import { receptionData } from "@/features/staff/reception";
import { can, dbContext, requireStaff } from "@/lib/auth/session";

export const metadata = { title: "Recepción" };

export default async function ReceptionPage() {
  const s = await requireStaff(["reception.operate"], "/reception");
  const data = await receptionData(dbContext(s), s.staff.business_id);
  return <ReceptionBoard initial={data} staffName={s.staff.display_name} isDemo={s.staff.is_demo}
    canOverride={can(s, "playroom.override_capacity")} canManage={can(s, "reservations.manage")} />;
}

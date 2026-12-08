import { StaffManager } from "@/components/staff/StaffManager";
import { PageHeader } from "@/components/staff/ui";
import { staffData } from "@/features/admin/staff";
import { dbContext, requireStaff } from "@/lib/auth/session";
import { env } from "@/lib/env";

export const metadata = { title: "Personal y roles" };

export default async function StaffPage() {
  const s = await requireStaff("staff.manage", "/admin/staff");
  const data = await staffData(dbContext(s), s.staff.business_id);
  return (
    <>
      <PageHeader title="Personal y roles" subtitle="Cada persona entra con su propia cuenta. Nadie puede cambiar sus propios permisos; solo el propietario asigna roles." />
      <StaffManager {...data} me={s.staff.staff_id} isOwner={s.staff.is_owner} canInvite={!env.demoMode && !!env.supabaseSecretKey} />
    </>
  );
}

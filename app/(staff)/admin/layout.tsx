import { AdminShell } from "@/components/staff/AdminShell";
import { requireStaff, dbContext } from "@/lib/auth/session";
import { query } from "@/lib/db";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff(undefined, "/admin");
  const [{ n }] = await query<{ n: number }>(dbContext(s), `select count(*)::int as n from public.notifications nt
    where nt.business_id = $1 and nt.created_at > now() - interval '7 days'
      and not exists (select 1 from public.notification_reads r where r.notification_id = nt.id and r.user_id = auth.uid())`, [s.staff.business_id]);
  return (
    <AdminShell perms={s.staff.permissions} isOwner={s.staff.is_owner} name={s.staff.display_name}
      roles={s.staff.roles.map((r) => r.name).join(", ")} isDemo={s.staff.is_demo} unread={n}>
      {children}
    </AdminShell>
  );
}

import Link from "next/link";
import { MarkAllRead } from "@/components/staff/MarkAllRead";
import { Empty, PageHeader } from "@/components/staff/ui";
import { dbContext, requireStaff } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";

export const metadata = { title: "Notificaciones" };
const LINK_FIX: Record<string, string> = { "/admin/birthdays": "/admin/events", "/admin/website": "/admin/content?tab=messages" };

export default async function NotificationsPage() {
  const s = await requireStaff(undefined, "/admin/notifications");
  const rows = await query<{ id: string; title: string; message: string; link: string | null; created_at: string; read: boolean }>(dbContext(s), `
    select n.id, n.title, n.message, n.link, n.created_at, exists (select 1 from public.notification_reads r where r.notification_id = n.id and r.user_id = auth.uid()) as read
    from public.notifications n where n.business_id = $1 order by n.created_at desc limit 100`, [s.staff.business_id]);
  const unread = rows.filter((r) => !r.read).length;
  return (
    <>
      <PageHeader title="Notificaciones" subtitle={unread ? `${unread} sin leer` : "Todo al día"} actions={unread > 0 && <MarkAllRead />} />
      {rows.length === 0 ? <Empty>Sin notificaciones.</Empty> : (
        <ul className="divide-y divide-line overflow-hidden rounded-[20px] border border-line bg-surface">
          {rows.map((n) => {
            const href = n.link ? LINK_FIX[n.link] ?? n.link : null;
            const body = (<><p className="flex items-center gap-2 font-medium">{!n.read && <span className="h-2 w-2 rounded-full bg-danger" aria-label="Sin leer" />}{n.title}</p>
              {n.message && <p className="text-sm text-muted">{n.message}</p>}<p className="text-xs text-muted">{fmtDateTime(n.created_at, "es")}</p></>);
            return <li key={n.id} className={n.read ? "" : "bg-sage/10"}>{href ? <Link href={href} className="block px-5 py-3 hover:bg-surface-muted">{body}</Link> : <div className="px-5 py-3">{body}</div>}</li>;
          })}
        </ul>
      )}
    </>
  );
}

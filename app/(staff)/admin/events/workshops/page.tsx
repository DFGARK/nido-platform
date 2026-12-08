import Link from "next/link";
import { SubNav } from "@/components/staff/SubNav";
import { EVENT_TABS } from "@/components/staff/events/tabs";
import { WorkshopsManager } from "@/components/staff/events/WorkshopsManager";
import { PageHeader } from "@/components/staff/ui";
import { listWorkshops } from "@/features/admin/events";
import { dbContext, requireStaff } from "@/lib/auth/session";
import { localDay } from "@/lib/dates";

export const metadata = { title: "Talleres y eventos públicos" };

export default async function WorkshopsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStaff("events.manage", "/admin/events/workshops");
  const past = (await searchParams).past === "1";
  const rows = await listWorkshops(dbContext(s), s.staff.business_id, past);
  return (
    <>
      <PageHeader title="Cumpleaños y eventos" subtitle="Talleres, cuentacuentos y actividades con inscripción. Los eventos pasados se ocultan solos de la web." />
      <SubNav items={EVENT_TABS} current="/admin/events/workshops" />
      <p className="mb-4 text-sm"><Link className="text-forest underline" href={past ? "?" : "?past=1"}>{past ? "Ver próximos" : "Ver pasados"}</Link></p>
      <WorkshopsManager rows={rows} today={localDay()} />
    </>
  );
}

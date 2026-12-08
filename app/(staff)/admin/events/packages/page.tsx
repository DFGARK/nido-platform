import { PackagesManager } from "@/components/staff/events/PackagesManager";
import { SubNav } from "@/components/staff/SubNav";
import { EVENT_TABS } from "@/components/staff/events/tabs";
import { PageHeader } from "@/components/staff/ui";
import { listPackages } from "@/features/admin/events";
import { dbContext, requireStaff } from "@/lib/auth/session";

export const metadata = { title: "Paquetes y extras" };

export default async function PackagesPage() {
  const s = await requireStaff("events.manage", "/admin/events/packages");
  const data = await listPackages(dbContext(s), s.staff.business_id);
  return (
    <>
      <PageHeader title="Cumpleaños y eventos" subtitle="Paquetes que se muestran en la web y alimentan el cotizador. Deja el precio vacío para “solicitar cotización”." />
      <SubNav items={EVENT_TABS} current="/admin/events/packages" />
      <PackagesManager {...data} />
    </>
  );
}

import { BlocksManager } from "@/components/staff/reservations/BlocksManager";
import { PageHeader } from "@/components/staff/ui";
import { listBlocks } from "@/features/admin/reservations";
import { dbContext, requireStaff } from "@/lib/auth/session";
import { localDay } from "@/lib/dates";

export const metadata = { title: "Bloqueos y cierres" };

export default async function BlocksPage() {
  const s = await requireStaff("reservations.manage", "/admin/reservations/blocks");
  const { blocks, resources } = await listBlocks(dbContext(s), s.staff.business_id);
  return (
    <>
      <PageHeader back={{ href: "/admin/reservations", label: "Reservaciones" }} title="Bloqueos y cierres"
        subtitle="Cierra horarios por mantenimiento, feriados o eventos, o reduce el cupo. Las reservas existentes no se cancelan solas: revisa los conflictos." />
      <BlocksManager blocks={blocks} resources={resources} today={localDay()} />
    </>
  );
}

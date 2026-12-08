import { ModifiersManager } from "@/components/staff/menu/ModifiersManager";
import { PageHeader } from "@/components/staff/ui";
import { listModifierGroups } from "@/features/admin/menu";
import { dbContext, requireStaff } from "@/lib/auth/session";

export const metadata = { title: "Variantes y extras" };

export default async function ModifiersPage() {
  const s = await requireStaff("menu.manage", "/admin/menu/modifiers");
  const groups = await listModifierGroups(dbContext(s), s.staff.business_id);
  return (
    <>
      <PageHeader back={{ href: "/admin/menu", label: "Menú" }} title="Variantes y extras"
        subtitle="Las variantes son una elección obligatoria (tamaño, tipo de leche). Los extras son opcionales (shot adicional, jarabe)." />
      <ModifiersManager groups={groups} />
    </>
  );
}

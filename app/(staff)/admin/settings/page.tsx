import { SettingsPanel } from "@/components/staff/SettingsPanel";
import { SubNav } from "@/components/staff/SubNav";
import { PageHeader } from "@/components/staff/ui";
import { settingsData } from "@/features/admin/settings";
import { dbContext, requireStaff } from "@/lib/auth/session";
import { localDay } from "@/lib/dates";

export const metadata = { title: "Configuración" };
const TABS = [["general", "Negocio y contacto"], ["playroom", "Playroom y políticas"], ["hours", "Horarios"], ["booking", "Capacidad y tarifas"], ["operation", "Operación"], ["flags", "Funciones"]] as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStaff("settings.manage", "/admin/settings");
  const sp = await searchParams;
  const tab = (TABS.find(([k]) => k === sp.tab)?.[0] ?? "general");
  const data = await settingsData(dbContext(s), s.staff.business_id);
  return (
    <>
      <PageHeader title="Configuración" subtitle="Datos oficiales del negocio, horarios, capacidad y funciones. Cada cambio queda en la auditoría." />
      <SubNav items={TABS.map(([k, l]) => ({ href: k === "general" ? "/admin/settings" : `/admin/settings?tab=${k}`, label: l }))} current={tab === "general" ? "/admin/settings" : `/admin/settings?tab=${tab}`} />
      <SettingsPanel tab={tab} data={data} today={localDay()} />
    </>
  );
}

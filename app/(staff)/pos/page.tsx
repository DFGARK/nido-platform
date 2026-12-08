import { PosApp } from "@/components/pos/PosApp";
import { getCatalog } from "@/features/catalog/queries";
import { posData } from "@/features/staff/pos";
import { can, dbContext, requireStaff } from "@/lib/auth/session";
import { query } from "@/lib/db";

export const metadata = { title: "Caja" };

export default async function PosPage() {
  const s = await requireStaff(["payments.register"], "/pos");
  const ctx = dbContext(s);
  const [data, catalog, flags] = await Promise.all([
    posData(ctx, s.staff.business_id), getCatalog(ctx),
    query<{ key: string; enabled: boolean }>(ctx, "select key, enabled from public.feature_flags where business_id = $1", [s.staff.business_id]),
  ]);
  const f = Object.fromEntries(flags.map((x) => [x.key, x.enabled]));
  return <PosApp initial={data} catalog={catalog} staffName={s.staff.display_name} isDemo={s.staff.is_demo}
    flags={{ tips: !!f.tips, pos: !!f.pos, printing: !!f.ticket_printing }}
    perms={{ cash: can(s, "cash.manage"), void: can(s, "payments.void"), discount: can(s, "discounts.apply") }} />;
}

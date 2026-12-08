import { NidoLogo } from "@/components/branding/Logo";
import { PrintButton } from "@/components/staff/PrintButton";
import { dbContext, requireStaff } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { qrSvg, tableUrl } from "@/lib/qr";

export const metadata = { title: "Hoja de QR" };

export default async function PrintQr() {
  const s = await requireStaff(["tables.manage", "tables.operate"], "/admin/tables/print");
  const tables = await query<{ label: string; public_token: string }>(dbContext(s),
    "select label, public_token from public.dining_tables where business_id = $1 and kind = 'table' and active order by length(label), label", [s.staff.business_id]);
  const cards = await Promise.all(tables.map(async (t) => ({ label: t.label, svg: await qrSvg(tableUrl(t.public_token)) })));
  return (
    <div>
      <div className="no-print mb-6 flex items-center justify-between">
        <p className="text-muted">Recorta cada tarjeta y colócala en su mesa. {s.staff.is_demo && <b className="text-warning">Modo demostración: estos QR apuntan a datos ficticios.</b>}</p>
        <PrintButton />
      </div>
      <div className="grid grid-cols-2 gap-6 md:grid-cols-3 print:grid-cols-3 print:gap-4">
        {cards.map((c) => (
          <div key={c.label} className="flex break-inside-avoid flex-col items-center rounded-3xl border-2 border-dashed border-line-strong bg-white p-6 text-center">
            <NidoLogo />
            <p className="font-display mt-3 text-4xl">Mesa {c.label}</p>
            <div className="mt-3 w-44" dangerouslySetInnerHTML={{ __html: c.svg }} />
            <p className="mt-3 text-sm">Escanea para ver el menú y ordenar</p>
            <p className="text-xs text-muted">Scan to order</p>
          </div>
        ))}
      </div>
    </div>
  );
}

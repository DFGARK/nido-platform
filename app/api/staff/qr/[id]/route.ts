import { can, dbContext, getSession } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { qrPng, qrSvg, tableUrl } from "@/lib/qr";

export const dynamic = "force-dynamic";

/** QR image for a table (staff only). ?format=svg|png */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s?.staff || !can(s, ["tables.manage", "tables.operate"])) return new Response("forbidden", { status: 403 });
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("not found", { status: 404 });
  const rows = await query<{ label: string; public_token: string }>(dbContext(s), "select label, public_token from public.dining_tables where id = $1 and business_id = $2", [id, s.staff.business_id]);
  if (!rows[0]) return new Response("not found", { status: 404 });
  const url = tableUrl(rows[0].public_token);
  const format = new URL(req.url).searchParams.get("format") === "png" ? "png" : "svg";
  const headers = { "Cache-Control": "private, no-store", "Content-Disposition": `inline; filename="nido-mesa-${rows[0].label}.${format}"` };
  if (format === "png") return new Response(new Uint8Array(await qrPng(url)), { headers: { ...headers, "Content-Type": "image/png" } });
  return new Response(await qrSvg(url), { headers: { ...headers, "Content-Type": "image/svg+xml" } });
}

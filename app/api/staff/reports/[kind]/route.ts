import { NextResponse } from "next/server";
import { can, dbContext, getSession } from "@/lib/auth/session";
import { toCsv } from "@/lib/csv";
import { AppError, query } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const q = (c: number) => (Number(c) / 100).toFixed(2);

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const s = await getSession();
  if (!s?.staff || !can(s, "reports.export")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const u = new URL(req.url);
  const from = u.searchParams.get("from") ?? ""; const to = u.searchParams.get("to") ?? "";
  if (!DAY.test(from) || !DAY.test(to)) return NextResponse.json({ error: "invalid_range" }, { status: 400 });
  const ctx = dbContext(s); const b = s.staff.business_id;
  let csv: string;
  try {
    if (kind === "sales") {
      const rows = await query<{ created_at: string; order_code: string; source: string; status: string; product: string; quantity: number; unit_price_cents: number; line_total_cents: number }>(
        ctx, "select * from public.report_order_lines($1, $2, $3)", [b, from, to]);
      csv = toCsv(["Fecha", "Pedido", "Origen", "Estado", "Producto", "Cantidad", "Precio unitario (Q)", "Total línea (Q)"],
        rows.map((r) => [fmtDateTime(r.created_at, "es"), r.order_code, r.source, r.status, r.product, r.quantity, q(r.unit_price_cents), q(r.line_total_cents)]));
    } else if (kind === "payments") {
      const rows = await query<{ created_at: string; code: string; method: string; kind: string; amount_cents: number; tip_cents: number; status: string; reference: string | null }>(
        ctx, "select * from public.report_payments($1, $2, $3)", [b, from, to]);
      csv = toCsv(["Fecha", "Código", "Método", "Tipo", "Monto (Q)", "Propina (Q)", "Estado", "Referencia"],
        rows.map((r) => [fmtDateTime(r.created_at, "es"), r.code, r.method, r.kind === "refund" ? "reembolso" : "pago", q(r.kind === "refund" ? -r.amount_cents : r.amount_cents), q(r.tip_cents), r.status === "voided" ? "anulado" : "válido", r.reference]));
    } else if (kind === "reservations") {
      const rows = await query<{ start_at: string; code: string; status: string; type: string; children: number; adults: number; source: string; price_estimate_cents: number | null }>(
        ctx, "select * from public.report_reservations($1, $2, $3)", [b, from, to]);
      csv = toCsv(["Fecha", "Código", "Estado", "Tipo", "Niños", "Adultos", "Origen", "Estimado (Q)"],
        rows.map((r) => [fmtDateTime(r.start_at, "es"), r.code, r.status, r.type, r.children, r.adults, r.source, r.price_estimate_cents === null ? "" : q(r.price_estimate_cents)]));
    } else {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
  } catch (e) {
    const code = e instanceof AppError ? e.code : "unexpected_error";
    return NextResponse.json({ error: code }, { status: e instanceof AppError ? e.status : 500 });
  }
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nido-${kind}-${from}_${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { formatQ, parseQ } from "@/lib/currency";
import { tx } from "@/lib/i18n/text";
import type { PosMethod } from "@/features/staff/pos";

export interface Split { method: string; amount_cents: number; reference?: string }

/** Mixed-method payment entry with change calculator. Calls onPay with integer cents. */
export function PaymentForm({ due, methods, tips, pending, cashOpen, onPay, submitLabel = "Cobrar" }: {
  due: number; methods: PosMethod[]; tips: boolean; pending: boolean; cashOpen: boolean; submitLabel?: string;
  onPay: (splits: Split[], tipCents: number) => void;
}) {
  const first = methods.find((m) => m.is_cash && cashOpen) ?? methods.find((m) => !m.is_cash) ?? methods[0];
  const [rows, setRows] = useState<{ method: string; amount: string; reference: string }[]>([{ method: first?.key ?? "", amount: (due / 100).toFixed(2), reference: "" }]);
  const [tip, setTip] = useState("");
  const [received, setReceived] = useState("");
  const [lastDue, setLastDue] = useState(due);
  if (lastDue !== due) { setLastDue(due); setRows([{ method: first?.key ?? "", amount: (due / 100).toFixed(2), reference: "" }]); }

  const cents = rows.map((r) => parseQ(r.amount));
  const sum = cents.reduce<number>((s, c) => s + (c ?? 0), 0);
  const tipC = tip ? parseQ(tip) : 0;
  const invalid = cents.some((c) => c === null || c <= 0) || tipC === null || sum <= 0 || sum > due;
  const cashRow = rows.findIndex((r) => methods.find((m) => m.key === r.method)?.is_cash);
  const cashAmount = cashRow >= 0 ? cents[cashRow] ?? 0 : 0;
  const recC = received ? parseQ(received) : null;
  const change = recC !== null && cashRow >= 0 ? recC - cashAmount - (tipC ?? 0) : null;
  const needsCash = rows.some((r) => methods.find((m) => m.key === r.method)?.is_cash) && !cashOpen;

  return (
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      if (invalid || needsCash) return;
      onPay(rows.map((r, i) => ({ method: r.method, amount_cents: cents[i]!, reference: r.reference || undefined })), tipC ?? 0);
    }}>
      {rows.map((r, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <select aria-label="Método de pago" value={r.method} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, method: e.target.value } : x)))}
            className="h-11 rounded-xl border border-line bg-warm-white px-3">
            {methods.map((m) => <option key={m.key} value={m.key} disabled={m.is_cash && !cashOpen}>{tx(m.name, "es")}{m.is_cash && !cashOpen ? " (caja cerrada)" : ""}</option>)}
          </select>
          <label className="flex items-center gap-1"><span className="text-muted">Q</span>
            <input aria-label="Monto" inputMode="decimal" value={r.amount} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))}
              className={cn("h-11 w-28 rounded-xl border bg-warm-white px-3 text-right tabular-nums", cents[i] === null ? "border-danger" : "border-line")} /></label>
          {!methods.find((m) => m.key === r.method)?.is_cash && (
            <input aria-label="Referencia (opcional)" placeholder="Referencia" maxLength={80} value={r.reference} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, reference: e.target.value } : x)))}
              className="h-11 w-36 rounded-xl border border-line bg-warm-white px-3 text-sm" />
          )}
          {rows.length > 1 && <button type="button" className="text-sm text-danger" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Quitar</button>}
        </div>
      ))}
      {rows.length < 4 && (
        <button type="button" className="text-sm font-medium text-forest underline-offset-4 hover:underline"
          onClick={() => setRows([...rows, { method: methods.find((m) => !m.is_cash)?.key ?? first?.key ?? "", amount: (Math.max(0, due - sum) / 100).toFixed(2), reference: "" }])}>
          + Dividir en otro método
        </button>
      )}
      {tips && <label className="flex items-center gap-2 text-sm">Propina <span className="text-muted">Q</span>
        <input inputMode="decimal" value={tip} onChange={(e) => setTip(e.target.value)} className="h-10 w-24 rounded-xl border border-line bg-warm-white px-3 text-right" /></label>}
      {cashRow >= 0 && (
        <div className="rounded-xl bg-surface-muted p-3 text-sm">
          <label className="flex items-center gap-2">Efectivo recibido <span className="text-muted">Q</span>
            <input inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} className="h-10 w-28 rounded-xl border border-line bg-warm-white px-3 text-right" /></label>
          <div className="mt-2 flex flex-wrap gap-2">
            {[5000, 10000, 20000].map((v) => <button key={v} type="button" className="rounded-full border border-line px-3 py-1" onClick={() => setReceived((v / 100).toFixed(2))}>{formatQ(v)}</button>)}
          </div>
          {change !== null && <p className={cn("mt-2 font-display text-xl", change < 0 ? "text-danger" : "")}>{change < 0 ? `Faltan ${formatQ(-change)}` : `Cambio: ${formatQ(change)}`}</p>}
        </div>
      )}
      <div className="flex items-center justify-between text-sm"><span>Por cobrar {formatQ(due)}</span><span className={cn(sum > due && "text-danger")}>Ingresado {formatQ(sum)}</span></div>
      {needsCash && <p className="text-sm text-danger">Abre la caja para recibir efectivo.</p>}
      <Button type="submit" size="lg" className="w-full" loading={pending} disabled={invalid || needsCash}>{submitLabel} {formatQ(sum + (tipC ?? 0))}</Button>
    </form>
  );
}

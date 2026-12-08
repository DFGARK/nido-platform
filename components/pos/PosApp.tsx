"use client";

import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { NidoMark } from "@/components/branding/Logo";
import { MenuBrowser } from "@/components/menu/MenuBrowser";
import type { CartLine, Category, Product } from "@/components/menu/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { LiveDot } from "@/components/staff/LiveDot";
import { ORDER_LABEL, PAY_LABEL } from "@/components/staff/labels";
import { useLive } from "@/components/staff/useLive";
import { useReason } from "@/components/staff/useReason";
import { PaymentForm, type Split } from "@/components/pos/PaymentForm";
import { cn } from "@/lib/cn";
import { formatQ, parseQ } from "@/lib/currency";
import { fmtTime } from "@/lib/dates";
import { tx } from "@/lib/i18n/text";
import { applyDiscount, cashMovement, closeCash, counterSale, loadPos, openCash, registerPayment, voidPayment } from "@/features/staff/pos-actions";
import type { posData } from "@/features/staff/pos";

type Data = Awaited<ReturnType<typeof posData>>;
const ERR: Record<string, string> = {
  overpayment: "El monto supera el saldo pendiente.", cash_not_open: "La caja no está abierta.", cash_already_open: "La caja ya está abierta.",
  tips_disabled: "Las propinas están desactivadas.", discount_above_limit: "El descuento supera el máximo permitido.", discount_already_applied: "Este pedido ya tiene un descuento.",
  discount_below_paid: "El descuento dejaría el total por debajo de lo ya pagado.", payment_must_match_total: "El pago debe cubrir el total exacto de la venta.",
  reason_required: "Escribe el motivo.", forbidden: "No tienes permiso para esta acción.", pos_disabled: "La caja está desactivada en la configuración.",
  already_voided: "Ese pago ya estaba anulado.", invalid_transition: "El pedido ya no admite cambios.",
};
const MOV: Record<string, string> = { opening: "Apertura", sale: "Venta", tip: "Propina", income: "Ingreso", expense: "Gasto", withdrawal: "Retiro", refund: "Devolución", void: "Anulación" };
const key = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");

export function PosApp({ initial, catalog, staffName, isDemo, flags, perms }: {
  initial: Data; catalog: Category[]; staffName: string; isDemo: boolean;
  flags: { tips: boolean; pos: boolean; printing: boolean }; perms: { cash: boolean; void: boolean; discount: boolean };
}) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<"accounts" | "counter" | "cash" | "payments">("accounts");
  const [sel, setSel] = useState<string | null>(initial.accounts[0]?.session_id ?? null);
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const [receipt, setReceipt] = useState<{ title: string; lines: [string, number][]; total: number; splits: Split[]; tip: number } | null>(null);
  const [pending, start] = useTransition();
  const [ask, reasonDialog] = useReason();
  const idem = useRef("");
  const [discountFor, setDiscountFor] = useState<{ id: string; code: string } | null>(null);
  const reload = useCallback(async () => { const r = await loadPos({}); if (r.ok) setData(r.data); }, []);
  const online = useLive(["orders", "tables", "cash"], reload);
  const cashOpen = !!data.cash.session;
  const methodName = (k: string) => tx(data.methods.find((m) => m.key === k)?.name, "es") || k;

  const run = <T,>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, ok?: string) => new Promise<T | null>((resolve) => start(async () => {
    const r = await fn();
    if (r.ok) { if (ok) setMsg({ text: ok, tone: "ok" }); } else setMsg({ text: ERR[r.error] ?? "No se pudo completar la operación.", tone: "err" });
    await reload();
    resolve(r.ok ? r.data : null);
  }));

  const acc = data.accounts.find((a) => a.session_id === sel) ?? null;

  if (!flags.pos) return <p className="p-10 text-center text-muted">La caja está desactivada. Actívala en Configuración.</p>;

  return (
    <div className="min-h-dvh bg-[#f3eee5]">
      {reasonDialog}
      <header className="no-print flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-3">
        <Link href="/admin" className="flex items-center gap-2"><NidoMark className="h-8 w-8" /><span className="font-display text-xl">Caja</span></Link>
        {isDemo && <span className="rounded border border-dashed border-warning/60 bg-[#fbf1dc] px-1.5 text-xs font-semibold uppercase text-warning">Demo</span>}
        <nav className="ml-2 flex gap-1.5" aria-label="Secciones de caja">
          {([["accounts", "Cuentas"], ["counter", "Mostrador"], ["cash", "Caja"], ["payments", "Pagos de hoy"]] as const).map(([k, l]) => (
            <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)} className={cn("rounded-full px-4 py-2 text-sm font-medium", tab === k ? "bg-ink text-warm-white" : "bg-surface-muted")}>{l}</button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <span className={cn("rounded-full px-3 py-1 text-xs font-medium", cashOpen ? "bg-sage/30 text-forest" : "bg-[#f8ecd2] text-warning")}>{cashOpen ? `Caja abierta · ${data.cash.register?.name}` : "Caja cerrada"}</span>
          <LiveDot online={online} /><span className="text-muted">{staffName}</span>
        </div>
      </header>
      {msg && <p role="status" className={cn("no-print px-4 py-2 text-sm", msg.tone === "ok" ? "bg-ink text-warm-white" : "bg-[#f6e1de] text-danger")}>{msg.text}</p>}

      <div className="no-print p-4">
        {tab === "accounts" && (
          <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
            <ul className="space-y-2" aria-label="Cuentas abiertas">
              {data.accounts.length === 0 && <li className="rounded-2xl bg-surface p-4 text-sm text-muted">No hay mesas abiertas.</li>}
              {data.accounts.map((a) => (
                <li key={a.session_id}>
                  <button aria-pressed={sel === a.session_id} onClick={() => { setSel(a.session_id); idem.current = ""; }}
                    className={cn("flex w-full items-center justify-between rounded-2xl border-2 bg-surface p-4 text-left", sel === a.session_id ? "border-forest" : "border-transparent")}>
                    <span className="font-display text-2xl">Mesa {a.table_label}</span>
                    <span className="text-right text-sm"><span className="block font-medium tabular-nums">{formatQ(a.due_cents)}</span><span className="text-muted">pendiente</span></span>
                  </button>
                </li>
              ))}
            </ul>
            {acc ? (
              <div className="grid gap-4 xl:grid-cols-[1fr_400px]">
                <section className="rounded-2xl border border-line bg-surface p-5">
                  <h2 className="font-display text-2xl">Mesa {acc.table_label}</h2>
                  <ul className="mt-4 space-y-4">
                    {acc.orders.map((o) => (
                      <li key={o.id} className="rounded-xl border border-line p-3">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <b>{o.code}</b><Badge tone={ORDER_LABEL[o.status]?.[1]}>{ORDER_LABEL[o.status]?.[0]}</Badge><Badge tone={PAY_LABEL[o.payment_status]?.[1]} dot>{PAY_LABEL[o.payment_status]?.[0]}</Badge>
                          {perms.discount && o.discount_cents === 0 && ["pending", "partial"].includes(o.payment_status) && o.status !== "cancelled" && (
                            <button className="ml-auto text-xs font-medium text-forest underline" onClick={() => setDiscountFor({ id: o.id, code: o.code })}>Aplicar descuento</button>
                          )}
                        </div>
                        <ul className="mt-2 space-y-1 text-sm">
                          {o.items.map((i, k) => <li key={k} className={cn("flex justify-between", i.status === "cancelled" && "text-muted line-through")}><span>{i.quantity}× {tx(i.name, "es")}</span><span className="tabular-nums">{formatQ(i.line_total_cents)}</span></li>)}
                        </ul>
                        {o.discount_cents > 0 && <p className="mt-1 flex justify-between text-sm text-forest"><span>Descuento</span><span>-{formatQ(o.discount_cents)}</span></p>}
                      </li>
                    ))}
                  </ul>
                  <dl className="mt-4 space-y-1 border-t border-line pt-3 text-sm">
                    <div className="flex justify-between"><dt>Total</dt><dd className="tabular-nums">{formatQ(acc.total_cents)}</dd></div>
                    <div className="flex justify-between"><dt>Pagado</dt><dd className="tabular-nums">{formatQ(acc.paid_cents)}</dd></div>
                    <div className="flex justify-between font-display text-2xl"><dt>Pendiente</dt><dd className="tabular-nums">{formatQ(acc.due_cents)}</dd></div>
                  </dl>
                </section>
                <section className="rounded-2xl border border-line bg-surface p-5">
                  <h2 className="mb-3 font-display text-xl">Cobrar</h2>
                  {acc.due_cents <= 0 ? <p className="text-sm text-muted">La cuenta está saldada. El mesero puede cerrar la mesa.</p> : (
                    <PaymentForm due={acc.due_cents} methods={data.methods} tips={flags.tips} pending={pending} cashOpen={cashOpen}
                      onPay={async (splits, tip) => {
                        if (!idem.current) idem.current = key();
                        const r = await run(() => registerPayment({ tableSessionId: acc.session_id, splits, tipCents: tip, cashSessionId: data.cash.session?.id ?? null, idempotencyKey: idem.current }), "Pago registrado.");
                        idem.current = "";
                        if (r) setReceipt({ title: `Mesa ${acc.table_label}`, lines: acc.orders.flatMap((o) => o.items.filter((i) => i.status !== "cancelled").map((i) => [`${i.quantity}× ${tx(i.name, "es")}`, i.line_total_cents] as [string, number])), total: acc.total_cents, splits, tip });
                      }} />
                  )}
                </section>
              </div>
            ) : <p className="rounded-2xl bg-surface p-8 text-center text-muted">Selecciona una cuenta.</p>}
          </div>
        )}

        {tab === "counter" && <Counter catalog={catalog} data={data} flags={flags} pending={pending} cashOpen={cashOpen}
          onSale={async (items, splits, tip, lines) => {
            const k = key();
            const r = await run(() => counterSale({ items, splits, tipCents: tip, cashSessionId: data.cash.session?.id ?? null, idempotencyKey: k }));
            if (r && r.ok) { setMsg({ text: `Venta ${r.code} registrada y enviada a cocina.`, tone: "ok" }); setReceipt({ title: `Mostrador · ${r.code}`, lines, total: r.total_cents, splits, tip }); return true; }
            if (r && !r.ok) setMsg({ text: "Un producto cambió o ya no está disponible. Revisa el pedido.", tone: "err" });
            return false;
          }} />}

        {tab === "cash" && (
          <div className="grid gap-4 lg:grid-cols-2">
            {!data.cash.session ? (
              <section className="rounded-2xl border border-line bg-surface p-5">
                <h2 className="font-display text-2xl">Abrir caja</h2>
                {!data.cash.register ? <p className="mt-2 text-muted">No hay una caja configurada.</p> : !perms.cash ? <p className="mt-2 text-muted">No tienes permiso para abrir la caja.</p> : (
                  <form className="mt-4 flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); const c = parseQ(String(new FormData(e.currentTarget).get("opening") ?? "")); if (c !== null) run(() => openCash({ registerId: data.cash.register!.id, openingCents: c }), "Caja abierta."); }}>
                    <label className="text-sm">Fondo inicial (Q)<input name="opening" inputMode="decimal" required defaultValue="0.00" className="mt-1 block h-11 w-36 rounded-xl border border-line bg-warm-white px-3 text-right" /></label>
                    <Button type="submit" loading={pending}>Abrir caja</Button>
                  </form>
                )}
              </section>
            ) : (
              <>
                <section className="rounded-2xl border border-line bg-surface p-5">
                  <h2 className="font-display text-2xl">Caja abierta</h2>
                  <p className="text-sm text-muted">Desde {fmtTime(data.cash.session.opened_at, "es")} · fondo {formatQ(data.cash.session.opening_cents)}</p>
                  <p className="mt-4 text-sm text-muted">Efectivo esperado</p>
                  <p className="font-display text-4xl tabular-nums">{formatQ(data.cash.session.expected_cents)}</p>
                  <ul className="mt-4 max-h-80 divide-y divide-line overflow-y-auto text-sm">
                    {data.cash.session.movements.map((m, i) => <li key={i} className="flex justify-between gap-3 py-2"><span>{fmtTime(m.created_at, "es")} · {MOV[m.kind] ?? m.kind}{m.reason && m.reason !== MOV[m.kind] ? ` — ${m.reason}` : ""}</span><span className={cn("tabular-nums", m.amount_cents < 0 && "text-danger")}>{formatQ(m.amount_cents)}</span></li>)}
                  </ul>
                </section>
                {perms.cash && (
                  <section className="space-y-6 rounded-2xl border border-line bg-surface p-5">
                    <form className="space-y-3" onSubmit={(e) => {
                      e.preventDefault(); const f = new FormData(e.currentTarget); const c = parseQ(String(f.get("amount") ?? ""));
                      if (c && c > 0) run(() => cashMovement({ sessionId: data.cash.session!.id, kind: f.get("kind") as "income", amountCents: c, reason: String(f.get("reason") ?? "") }), "Movimiento registrado.").then(() => (e.target as HTMLFormElement).reset());
                    }}>
                      <h3 className="font-display text-xl">Ingreso, gasto o retiro</h3>
                      <div className="flex flex-wrap gap-2">
                        <select name="kind" className="h-11 rounded-xl border border-line bg-warm-white px-3" aria-label="Tipo"><option value="expense">Gasto</option><option value="withdrawal">Retiro</option><option value="income">Ingreso</option></select>
                        <input name="amount" inputMode="decimal" required placeholder="Monto" aria-label="Monto" className="h-11 w-28 rounded-xl border border-line bg-warm-white px-3 text-right" />
                        <input name="reason" required minLength={2} maxLength={200} placeholder="Motivo" aria-label="Motivo" className="h-11 flex-1 rounded-xl border border-line bg-warm-white px-3" />
                      </div>
                      <Button type="submit" variant="secondary" loading={pending}>Registrar</Button>
                    </form>
                    <form className="space-y-3 border-t border-line pt-5" onSubmit={async (e) => {
                      e.preventDefault(); const f = new FormData(e.currentTarget); const c = parseQ(String(f.get("counted") ?? ""));
                      if (c === null) return;
                      const r = await run(() => closeCash({ sessionId: data.cash.session!.id, countedCents: c, notes: String(f.get("notes") ?? "") || undefined }));
                      if (r) setMsg({ text: r.difference_cents === 0 ? "Caja cerrada sin diferencias." : `Caja cerrada con diferencia de ${formatQ(r.difference_cents)}.`, tone: r.difference_cents === 0 ? "ok" : "err" });
                    }}>
                      <h3 className="font-display text-xl">Cerrar caja</h3>
                      <label className="block text-sm">Efectivo contado (Q)<input name="counted" inputMode="decimal" required className="mt-1 block h-11 w-40 rounded-xl border border-line bg-warm-white px-3 text-right" /></label>
                      <label className="block text-sm">Observaciones (obligatorias si hay diferencia)<textarea name="notes" rows={2} maxLength={300} className="mt-1 block w-full rounded-xl border border-line bg-warm-white p-3" /></label>
                      <Button type="submit" loading={pending}>Cerrar caja</Button>
                    </form>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {tab === "payments" && (
          <section className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs uppercase tracking-wider text-muted"><tr><th className="p-3">Hora</th><th className="p-3">Código</th><th className="p-3">Cuenta</th><th className="p-3">Método</th><th className="p-3 text-right">Monto</th><th className="p-3">Estado</th><th className="p-3"><span className="sr-only">Acciones</span></th></tr></thead>
              <tbody className="divide-y divide-line">
                {data.payments.map((p) => (
                  <tr key={p.id} className={cn(p.status === "voided" && "text-muted")}>
                    <td className="p-3">{fmtTime(p.created_at, "es")}</td><td className="p-3">{p.code}</td><td className="p-3">{p.table_label ?? "—"}</td><td className="p-3">{methodName(p.method_key)}</td>
                    <td className="p-3 text-right tabular-nums">{p.kind === "refund" ? "-" : ""}{formatQ(p.amount_cents)}{p.tip_cents ? ` (+${formatQ(p.tip_cents)})` : ""}</td>
                    <td className="p-3">{p.status === "voided" ? <span title={p.void_reason ?? ""}>Anulado</span> : p.kind === "refund" ? "Devolución" : "Válido"}</td>
                    <td className="p-3 text-right">{perms.void && p.status === "valid" && p.kind === "payment" && (
                      <button className="text-xs text-danger underline" onClick={async () => { const reason = await ask(`Anular pago ${p.code}`, "La anulación queda registrada en auditoría."); if (reason) run(() => voidPayment({ paymentId: p.id, reason }), "Pago anulado."); }}>Anular</button>
                    )}</td>
                  </tr>
                ))}
                {data.payments.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted">Sin pagos registrados hoy.</td></tr>}
              </tbody>
            </table>
          </section>
        )}
      </div>

      {discountFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="disc-h">
          <form className="w-[min(92vw,420px)] space-y-3 rounded-[24px] bg-surface p-6 shadow-lift" onSubmit={async (e) => {
            e.preventDefault(); const f = new FormData(e.currentTarget);
            const kind = f.get("kind") as "percent" | "fixed"; const value = Number(String(f.get("value")).replace(",", "."));
            if (!(value > 0)) return;
            const r = await run(() => applyDiscount({ orderId: discountFor.id, kind, value, reason: String(f.get("reason") ?? "") }), "Descuento aplicado.");
            if (r) setDiscountFor(null);
          }}>
            <h2 id="disc-h" className="font-display text-2xl">Descuento · {discountFor.code}</h2>
            <div className="flex gap-2">
              <select name="kind" aria-label="Tipo de descuento" className="h-11 rounded-xl border border-line bg-warm-white px-3"><option value="percent">Porcentaje (%)</option><option value="fixed">Monto (Q)</option></select>
              <input name="value" required inputMode="decimal" aria-label="Valor" placeholder="10" className="h-11 w-28 rounded-xl border border-line bg-warm-white px-3 text-right" />
            </div>
            <label className="block text-sm">Motivo<textarea name="reason" required minLength={2} maxLength={300} rows={2} className="mt-1 block w-full rounded-xl border border-line bg-warm-white p-3" /></label>
            <p className="text-xs text-muted">Queda registrado en auditoría. No se acumulan descuentos.</p>
            <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setDiscountFor(null)}>Cancelar</Button><Button type="submit" loading={pending}>Aplicar</Button></div>
          </form>
        </div>
      )}

      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 print:static print:bg-transparent" role="dialog" aria-modal="true" aria-label="Comprobante">
          <div className="w-[320px] rounded-2xl bg-white p-6 font-mono text-sm text-black shadow-lift print:shadow-none">
            <p className="text-center font-bold">NIDO Playroom &amp; Coffee</p>
            {isDemo && <p className="text-center text-xs">*** DEMOSTRACIÓN — SIN VALOR ***</p>}
            <p className="mt-1 text-center text-xs">Comprobante interno · no es factura</p>
            <p className="mt-3">{receipt.title}</p><p className="text-xs">{new Date().toLocaleString("es-GT", { timeZone: "America/Guatemala" })}</p>
            <hr className="my-2 border-dashed border-black" />
            {receipt.lines.map(([l, c], i) => <p key={i} className="flex justify-between gap-2"><span>{l}</span><span>{formatQ(c)}</span></p>)}
            <hr className="my-2 border-dashed border-black" />
            <p className="flex justify-between font-bold"><span>TOTAL</span><span>{formatQ(receipt.total)}</span></p>
            {receipt.splits.map((s, i) => <p key={i} className="flex justify-between"><span>{methodName(s.method)}</span><span>{formatQ(s.amount_cents)}</span></p>)}
            {receipt.tip > 0 && <p className="flex justify-between"><span>Propina</span><span>{formatQ(receipt.tip)}</span></p>}
            <div className="no-print mt-5 flex gap-2">
              {flags.printing && <Button size="sm" onClick={() => window.print()}>Imprimir</Button>}
              <Button size="sm" variant="ghost" onClick={() => setReceipt(null)}>Cerrar</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Counter({ catalog, data, flags, pending, cashOpen, onSale }: {
  catalog: Category[]; data: Data; flags: { tips: boolean }; pending: boolean; cashOpen: boolean;
  onSale: (items: { product_id: string; quantity: number; modifier_ids: string[]; notes?: string; expected_unit_cents: number }[], splits: Split[], tip: number, lines: [string, number][]) => Promise<boolean>;
}) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const products = useMemo(() => new Map(catalog.flatMap((c) => c.products).map((p) => [p.id, p])), [catalog]);
  const total = cart.reduce((s, l) => s + l.unit_cents * l.quantity, 0);
  const add = (p: Product, s: { modifier_ids: string[]; quantity: number; notes: string; unit_cents: number }) =>
    setCart((c) => [...c, { key: `${p.id}-${Date.now()}`, product_id: p.id, modifier_ids: s.modifier_ids, quantity: s.quantity, notes: s.notes, unit_cents: s.unit_cents }]);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_420px]">
      <div className="rounded-2xl border border-line bg-surface px-5 pb-5"><MenuBrowser categories={catalog} canOrder onAdd={add} stickyTop={0} /></div>
      <section className="h-fit rounded-2xl border border-line bg-surface p-5 lg:sticky lg:top-4">
        <h2 className="font-display text-2xl">Venta en mostrador</h2>
        {cart.length === 0 ? <p className="mt-3 text-sm text-muted">Agrega productos desde el menú.</p> : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {cart.map((l) => {
              const p = products.get(l.product_id);
              return (
                <li key={l.key} className="flex items-center justify-between gap-2 py-2">
                  <span>{l.quantity}× {p ? tx(p.name, "es") : "—"}{l.notes && <span className="block text-xs text-muted">“{l.notes}”</span>}</span>
                  <span className="flex items-center gap-2"><span className="tabular-nums">{formatQ(l.unit_cents * l.quantity)}</span>
                    <button className="text-danger" aria-label="Quitar" onClick={() => setCart(cart.filter((x) => x.key !== l.key))}>×</button></span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 flex justify-between font-display text-2xl"><span>Total</span><span className="tabular-nums">{formatQ(total)}</span></p>
        {total > 0 && (
          <div className="mt-4">
            <PaymentForm due={total} methods={data.methods} tips={flags.tips} pending={pending} cashOpen={cashOpen} submitLabel="Cobrar y enviar"
              onPay={async (splits, tip) => {
                const ok = await onSale(cart.map((l) => ({ product_id: l.product_id, quantity: l.quantity, modifier_ids: l.modifier_ids, notes: l.notes || undefined, expected_unit_cents: l.unit_cents })),
                  splits, tip, cart.map((l) => [`${l.quantity}× ${tx(products.get(l.product_id)?.name, "es")}`, l.unit_cents * l.quantity]));
                if (ok) setCart([]);
              }} />
          </div>
        )}
      </section>
    </div>
  );
}

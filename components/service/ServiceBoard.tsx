"use client";

import { useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { NidoMark } from "@/components/branding/Logo";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { LiveDot } from "@/components/staff/LiveDot";
import { ORDER_LABEL } from "@/components/staff/labels";
import { useLive } from "@/components/staff/useLive";
import { elapsedLabel, useNow } from "@/components/staff/useNow";
import { useReason } from "@/components/staff/useReason";
import { cn } from "@/lib/cn";
import { formatQ } from "@/lib/currency";
import { tx } from "@/lib/i18n/text";
import { orderAction } from "@/features/staff/order-actions";
import { closeTable, loadService, openTable, resolveRequest, setTableStatus } from "@/features/staff/service-actions";
import type { BoardOrder } from "@/features/staff/orders";
import type { ServiceRequest, ServiceTable } from "@/features/staff/service";

type Data = { tables: ServiceTable[]; requests: ServiceRequest[]; orders: BoardOrder[] };
const REQ: Record<string, string> = { call_waiter: "Llama al mesero", request_bill: "Pide la cuenta", assistance: "Necesita ayuda" };
const ERR: Record<string, string> = {
  session_has_pending: "La mesa tiene pedidos sin entregar o saldo pendiente.", session_already_open: "La mesa ya está abierta.",
  invalid_transition: "El pedido cambió de estado. Actualizando…", forbidden: "No tienes permiso para esta acción.", reason_required: "Escribe el motivo.",
  table_out_of_service: "La mesa está fuera de servicio.",
};

export function ServiceBoard({ initial, staffName, isDemo, canManage, canPos }: { initial: Data; staffName: string; isDemo: boolean; canManage: boolean; canPos: boolean }) {
  const [data, setData] = useState(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [ask, reasonDialog] = useReason();
  const now = useNow(20000);
  const reload = useCallback(async () => { const r = await loadService({}); if (r.ok) setData(r.data); }, []);
  const online = useLive(["orders", "tables", "service_requests"], reload);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok?: string) => start(async () => {
    setMsg(null);
    const r = await fn();
    setMsg(r.ok ? ok ?? null : ERR[r.error ?? ""] ?? "No se pudo completar la acción.");
    await reload();
  });

  const approvals = data.orders.filter((o) => o.status === "pending_acceptance");
  const ready = data.orders.filter((o) => o.status === "ready");
  const table = data.tables.find((t) => t.id === selected) ?? null;
  const tableOrders = table?.session ? data.orders.filter((o) => o.table_label === table.label) : [];

  return (
    <div className="min-h-dvh bg-[#f3eee5]">
      {reasonDialog}
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-3">
        <Link href="/admin" className="flex items-center gap-2"><NidoMark className="h-8 w-8" /><span className="font-display text-xl">Servicio</span></Link>
        {isDemo && <span className="rounded border border-dashed border-warning/60 bg-[#fbf1dc] px-1.5 text-xs font-semibold uppercase text-warning">Demo</span>}
        {canPos && <Link href="/pos" className="ml-2 rounded-full bg-surface-muted px-4 py-2 text-sm font-medium">Caja</Link>}
        <div className="ml-auto flex items-center gap-4 text-sm"><LiveDot online={online} /><span className="text-muted">{staffName}</span></div>
      </header>
      {msg && <p role="status" className="bg-ink px-4 py-2 text-sm text-warm-white">{msg}</p>}

      <div className="grid gap-4 p-4 xl:grid-cols-[1fr_380px]">
        <section aria-labelledby="tables-h">
          <h2 id="tables-h" className="sr-only">Mesas</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
            {data.tables.map((t) => {
              const s = t.session;
              const req = data.requests.filter((r) => r.table_id === t.id);
              const state = s ? (s.pending_approval ? "approval" : s.ready_orders ? "ready" : "busy") : t.service_status;
              const style: Record<string, string> = {
                available: "bg-warm-white border-line", busy: "bg-sage/25 border-sage", ready: "bg-[#e5efe3] border-success", approval: "bg-[#f8ecd2] border-warning",
                needs_cleaning: "bg-honey/25 border-honey border-dashed", out_of_service: "bg-surface-muted border-line text-muted", reserved: "bg-info/10 border-info/40",
              };
              const label: Record<string, string> = { available: "Libre", busy: "Ocupada", ready: "Pedido listo", approval: "Por aprobar", needs_cleaning: "Limpieza", out_of_service: "Fuera de servicio", reserved: "Reservada" };
              return (
                <li key={t.id}>
                  <button onClick={() => setSelected(t.id)} aria-pressed={selected === t.id}
                    className={cn("relative flex h-32 w-full flex-col rounded-2xl border-2 p-3 text-left transition-shadow hover:shadow-soft", style[state], selected === t.id && "ring-2 ring-forest ring-offset-2")}>
                    <span className="font-display text-3xl leading-none">{t.label}</span>
                    <span className="mt-1 text-xs font-medium">{label[state] ?? state}</span>
                    {s && <span className="mt-auto flex justify-between text-sm"><span className="tabular-nums">{formatQ(s.total_cents)}</span><span className="text-muted">{elapsedLabel(s.opened_at, now)}</span></span>}
                    {req.length > 0 && <span className="absolute right-2 top-2 rounded-full bg-danger px-2 py-0.5 text-xs font-semibold text-warm-white live-dot">{req.length}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="space-y-4">
          {table ? (
            <TablePanel table={table} orders={tableOrders} pending={pending} canManage={canManage} onClose={() => setSelected(null)} run={run} ask={ask} />
          ) : (
            <>
              <Panel title="Solicitudes" count={data.requests.length}>
                {data.requests.length === 0 ? <p className="text-sm text-muted">Sin solicitudes.</p> : data.requests.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#f6e1de] px-3 py-2">
                    <span><b>Mesa {r.table_label}</b> · {REQ[r.kind]} <span className="text-xs text-muted">({elapsedLabel(r.created_at, now)})</span></span>
                    <Button size="sm" variant="secondary" onClick={() => run(() => resolveRequest({ requestId: r.id }))}>Atendida</Button>
                  </div>
                ))}
              </Panel>
              <Panel title="Pedidos por aprobar" count={approvals.length}>
                {approvals.length === 0 ? <p className="text-sm text-muted">Nada por aprobar.</p> : approvals.map((o) => (
                  <OrderMini key={o.id} o={o}>
                    <Button size="sm" onClick={() => run(() => orderAction({ orderId: o.id, action: "approve" }), `Pedido ${o.code} enviado a cocina.`)}>Aprobar</Button>
                    <Button size="sm" variant="ghost" onClick={async () => { const reason = await ask(`Rechazar pedido ${o.code}`); if (reason) run(() => orderAction({ orderId: o.id, action: "reject", reason })); }}>Rechazar</Button>
                  </OrderMini>
                ))}
              </Panel>
              <Panel title="Listos para entregar" count={ready.length}>
                {ready.length === 0 ? <p className="text-sm text-muted">Nada listo por ahora.</p> : ready.map((o) => (
                  <OrderMini key={o.id} o={o}>
                    <Button size="sm" onClick={() => run(() => orderAction({ orderId: o.id, action: "deliver" }), `Pedido ${o.code} entregado.`)}>Entregado</Button>
                  </OrderMini>
                ))}
              </Panel>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function Panel({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="mb-3 flex items-center gap-2 font-display text-lg">{title}{count > 0 && <span className="rounded-full bg-forest px-2 text-sm text-warm-white">{count}</span>}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function OrderMini({ o, children }: { o: BoardOrder; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="text-sm"><b>{o.table_label ? `Mesa ${o.table_label}` : "Mostrador"}</b> · {o.code} · {formatQ(o.total_cents)}</p>
      <p className="mt-1 text-sm text-muted">{o.items.filter((i) => i.status !== "cancelled").map((i) => `${i.quantity}× ${tx(i.name, "es")}`).join(", ")}</p>
      <div className="mt-2 flex gap-2">{children}</div>
    </div>
  );
}

function TablePanel({ table, orders, pending, canManage, onClose, run, ask }: {
  table: ServiceTable; orders: BoardOrder[]; pending: boolean; canManage: boolean; onClose: () => void; ask: (t: string, h?: string) => Promise<string | null>;
  run: (fn: () => Promise<{ ok: boolean; error?: string }>, ok?: string) => void;
}) {
  const [guests, setGuests] = useState(2);
  const [withCode, setWithCode] = useState(true);
  const s = table.session;
  return (
    <section className="rounded-2xl border border-line bg-surface p-5" aria-label={`Mesa ${table.label}`}>
      <div className="flex items-center justify-between">
        <h2 className="font-display text-3xl">Mesa {table.label}</h2>
        <button onClick={onClose} className="h-9 w-9 rounded-full bg-surface-muted" aria-label="Cerrar panel">×</button>
      </div>
      <p className="text-sm text-muted">{table.area ?? "Salón"} · {table.capacity} personas</p>
      {!s ? (
        <div className="mt-5 space-y-4">
          {table.service_status === "needs_cleaning" && (
            <Button className="w-full" variant="honey" onClick={() => run(() => setTableStatus({ tableId: table.id, status: "available" }), "Mesa lista.")}>Marcar como limpia</Button>
          )}
          {table.service_status !== "out_of_service" && (
            <>
              <label className="flex items-center justify-between gap-3"><span>Personas</span>
                <input type="number" min={1} max={60} value={guests} onChange={(e) => setGuests(Number(e.target.value) || 1)} className="w-20 rounded-lg border border-line bg-warm-white px-3 py-2 text-center" /></label>
              <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={withCode} onChange={(e) => setWithCode(e.target.checked)} className="h-5 w-5" />Pedir código de 4 dígitos para ordenar por QR</label>
              <Button className="w-full" size="lg" loading={pending} onClick={() => run(() => openTable({ tableId: table.id, guests, withCode, requireApproval: false }), `Mesa ${table.label} abierta.`)}>Abrir mesa</Button>
            </>
          )}
          <div className="flex gap-2">
            {table.service_status !== "out_of_service"
              ? <Button size="sm" variant="ghost" onClick={() => run(() => setTableStatus({ tableId: table.id, status: "out_of_service" }))}>Fuera de servicio</Button>
              : <Button size="sm" variant="secondary" onClick={() => run(() => setTableStatus({ tableId: table.id, status: "available" }))}>Habilitar mesa</Button>}
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {s.access_code && (
            <div className="rounded-2xl bg-cream p-4 text-center">
              <p className="text-xs uppercase tracking-wider text-muted">Código para los clientes</p>
              <p className="font-mono text-4xl font-semibold tracking-[0.4em]">{s.access_code}</p>
            </div>
          )}
          <dl className="grid grid-cols-3 gap-2 text-center text-sm">
            <div className="rounded-xl bg-surface-muted p-2"><dt className="text-muted">Consumo</dt><dd className="font-medium tabular-nums">{formatQ(s.total_cents)}</dd></div>
            <div className="rounded-xl bg-surface-muted p-2"><dt className="text-muted">Pagado</dt><dd className="font-medium tabular-nums">{formatQ(s.paid_cents)}</dd></div>
            <div className="rounded-xl bg-surface-muted p-2"><dt className="text-muted">Pedidos</dt><dd className="font-medium">{s.orders}</dd></div>
          </dl>
          <ul className="space-y-2">
            {orders.map((o) => (
              <li key={o.id} className="rounded-xl border border-line p-3 text-sm">
                <div className="flex justify-between"><b>{o.code}</b><Badge tone={ORDER_LABEL[o.status]?.[1]} dot>{ORDER_LABEL[o.status]?.[0]}</Badge></div>
                <p className="mt-1 text-muted">{o.items.map((i) => `${i.quantity}× ${tx(i.name, "es")}`).join(", ")}</p>
                {o.status === "ready" && <Button size="sm" className="mt-2" onClick={() => run(() => orderAction({ orderId: o.id, action: "deliver" }))}>Entregado</Button>}
              </li>
            ))}
          </ul>
          <Button className="w-full" variant="secondary" loading={pending} onClick={() => run(() => closeTable({ sessionId: s.id }), `Mesa ${table.label} cerrada.`)}>Cerrar mesa</Button>
          {canManage && (
            <button className="w-full text-center text-xs text-danger underline" onClick={async () => { const reason = await ask("Forzar cierre de mesa", "La mesa tiene pendientes. El motivo queda registrado en auditoría."); if (reason) run(() => closeTable({ sessionId: s.id, force: true, reason })); }}>
              Forzar cierre con pendientes
            </button>
          )}
        </div>
      )}
    </section>
  );
}

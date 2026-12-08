"use client";

import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { NidoMark } from "@/components/branding/Logo";
import { LiveDot } from "@/components/staff/LiveDot";
import { useLive } from "@/components/staff/useLive";
import { elapsedLabel, useNow } from "@/components/staff/useNow";
import { cn } from "@/lib/cn";
import { tx } from "@/lib/i18n/text";
import { bumpOrder, loadBoard, setItemStatus } from "@/features/staff/order-actions";
import type { BoardItem, BoardOrder, Station } from "@/features/staff/orders";

const ITEM_NEXT: Record<string, "preparing" | "ready" | null> = { pending: "preparing", preparing: "ready", ready: null };
const ITEM_LABEL: Record<string, string> = { pending: "En espera", preparing: "Preparando", ready: "Listo", delivered: "Entregado", cancelled: "Cancelado" };

function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx(); const o = ctx.createOscillator(); const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination); o.frequency.value = 880; g.gain.setValueAtTime(0.15, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5); o.start(); o.stop(ctx.currentTime + 0.5);
  } catch {}
}

export function KitchenBoard({ initial, stations, staffName, isDemo }: { initial: BoardOrder[]; stations: Station[]; staffName: string; isDemo: boolean }) {
  const [orders, setOrders] = useState(initial);
  const [station, setStation] = useState<string>("all");
  const [sound, setSound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const known = useRef(new Set(initial.map((o) => o.id)));
  const now = useNow(15000);

  const reload = useCallback(async () => {
    const r = await loadBoard({ statuses: ["new", "accepted", "in_preparation", "ready"] });
    if (!r.ok) return;
    const fresh = r.data.filter((o) => !known.current.has(o.id));
    fresh.forEach((o) => known.current.add(o.id));
    if (fresh.length && sound) beep();
    setOrders(r.data);
  }, [sound]);
  const online = useLive(["orders"], reload);

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) setError(r.error === "invalid_transition" ? "Ese cambio ya no es posible: el pedido cambió. Actualizando…" : "No se pudo actualizar. Intenta de nuevo.");
    await reload();
  });

  const visible = useMemo(() => orders
    .map((o) => ({ ...o, items: o.items.filter((i) => i.status !== "cancelled" && i.status !== "delivered" && (station === "all" || i.station_key === station)) }))
    .filter((o) => o.items.length > 0), [orders, station]);

  const col = (o: (typeof visible)[number]) => o.items.every((i) => i.status === "ready") ? "ready" : o.items.some((i) => i.status !== "pending") ? "prep" : "new";
  const columns = [
    { key: "new", title: "Nuevos", tone: "border-info/40" },
    { key: "prep", title: "En preparación", tone: "border-honey" },
    { key: "ready", title: "Listos para entregar", tone: "border-success/50" },
  ] as const;

  return (
    <div className="flex min-h-dvh flex-col bg-[#f3eee5]">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-3">
        <Link href="/admin" className="flex items-center gap-2"><NidoMark className="h-8 w-8" /><span className="font-display text-xl">Cocina</span></Link>
        {isDemo && <span className="rounded border border-dashed border-warning/60 bg-[#fbf1dc] px-1.5 text-xs font-semibold uppercase text-warning">Demo</span>}
        <nav className="ml-2 flex gap-1.5" aria-label="Estación">
          {[{ key: "all", label: "Todas" }, ...stations.map((s) => ({ key: s.key, label: tx(s.name, "es") }))].map((s) => (
            <button key={s.key} aria-pressed={station === s.key} onClick={() => setStation(s.key)}
              className={cn("rounded-full px-4 py-2 text-sm font-medium", station === s.key ? "bg-ink text-warm-white" : "bg-surface-muted")}>{s.label}</button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={sound} onChange={(e) => { setSound(e.target.checked); if (e.target.checked) beep(); }} className="h-4 w-4" />Sonido</label>
          <LiveDot online={online} />
          <span className="text-muted">{staffName}</span>
        </div>
      </header>
      {error && <p role="alert" className="bg-[#f6e1de] px-4 py-2 text-sm text-danger">{error}</p>}
      <div className="grid flex-1 gap-4 p-4 lg:grid-cols-3">
        {columns.map((c) => {
          const list = visible.filter((o) => col(o) === c.key);
          return (
            <section key={c.key} aria-labelledby={`col-${c.key}`} className="flex min-h-0 flex-col">
              <h2 id={`col-${c.key}`} className="mb-3 flex items-center gap-2 font-display text-xl">{c.title}<span className="rounded-full bg-surface px-2 text-sm">{list.length}</span></h2>
              <ul className="space-y-3">
                {list.map((o) => <Ticket key={o.id} o={o} now={now} tone={c.tone} act={act} />)}
                {list.length === 0 && <li className="rounded-2xl border border-dashed border-line-strong p-6 text-center text-sm text-muted">Sin pedidos</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Ticket({ o, now, tone, act }: { o: BoardOrder; now: number; tone: string; act: (fn: () => Promise<{ ok: boolean; error?: string }>) => void }) {
  const mins = (now - new Date(o.accepted_at ?? o.created_at).getTime()) / 60000;
  const late = mins > 20 ? "bg-danger text-warm-white" : mins > 10 ? "bg-honey text-ink" : "bg-surface-muted";
  const pending = o.items.filter((i) => i.status === "pending" || i.status === "preparing");
  return (
    <li className={cn("rounded-2xl border-l-4 bg-surface p-4 shadow-soft", tone)}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-display text-2xl leading-none">{o.table_label ? `Mesa ${o.table_label}` : o.source === "pos" ? "Mostrador" : "Para llevar"}</p>
          <p className="mt-1 text-xs text-muted">{o.code} · {o.source === "qr" ? "QR" : o.source === "pos" ? "Caja" : "Mesero"}</p>
        </div>
        <span className={cn("rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums", late)}>{elapsedLabel(o.accepted_at ?? o.created_at, now)}</span>
      </div>
      {o.notes && <p className="mt-2 rounded-lg bg-[#fbf1dc] px-3 py-2 text-sm font-medium">⚠ {o.notes}</p>}
      <ul className="mt-3 space-y-1.5">
        {o.items.map((i) => <ItemRow key={i.id} i={i} act={act} />)}
      </ul>
      {pending.length > 0 && (
        <button onClick={() => act(() => bumpOrder({ itemIds: pending.map((i) => i.id) }))}
          className="mt-3 w-full rounded-xl bg-forest py-3 font-medium text-warm-white hover:bg-primary-hover">Todo listo</button>
      )}
    </li>
  );
}

function ItemRow({ i, act }: { i: BoardItem; act: (fn: () => Promise<{ ok: boolean; error?: string }>) => void }) {
  const next = ITEM_NEXT[i.status];
  return (
    <li>
      <button disabled={!next} onClick={() => next && act(() => setItemStatus({ itemId: i.id, status: next }))}
        onContextMenu={(e) => { e.preventDefault(); if (i.status !== "pending") act(() => setItemStatus({ itemId: i.id, status: "pending" })); }}
        aria-label={`${i.quantity} ${tx(i.name, "es")}: ${ITEM_LABEL[i.status]}${next ? `. Cambiar a ${ITEM_LABEL[next]}` : ""}`}
        className={cn("flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left transition-colors",
          i.status === "ready" ? "bg-sage/25 line-through decoration-forest/50" : i.status === "preparing" ? "bg-honey/30" : "hover:bg-surface-muted")}>
        <span className="font-display text-xl tabular-nums">{i.quantity}×</span>
        <span className="flex-1">
          <span className="block text-lg font-medium leading-tight">{tx(i.name, "es")}</span>
          {i.modifiers.length > 0 && <span className="block text-sm text-muted">{i.modifiers.map((m) => tx(m, "es")).join(" · ")}</span>}
          {i.notes && <span className="block text-sm font-medium text-danger">“{i.notes}”</span>}
        </span>
        <span className="text-xs text-muted">{ITEM_LABEL[i.status]}</span>
      </button>
    </li>
  );
}

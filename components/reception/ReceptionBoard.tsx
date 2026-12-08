"use client";

import { useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { NidoMark } from "@/components/branding/Logo";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { LiveDot } from "@/components/staff/LiveDot";
import { RES_LABEL } from "@/components/staff/labels";
import { useLive } from "@/components/staff/useLive";
import { useNow } from "@/components/staff/useNow";
import { useReason } from "@/components/staff/useReason";
import { cn } from "@/lib/cn";
import { fmtTime } from "@/lib/dates";
import { tx } from "@/lib/i18n/text";
import { whatsappLink } from "@/lib/integrations/whatsapp";
import { checkout, extendVisit, loadReception, reservationTransition, walkIn } from "@/features/staff/reception-actions";
import type { ReceptionData, Visit } from "@/features/staff/reception";

const ERR: Record<string, string> = {
  capacity_exceeded: "No hay cupo suficiente en este momento.", hard_capacity_limit: "Se alcanzó el límite máximo absoluto del playroom.",
  slot_blocked: "El playroom está bloqueado en este horario.", invalid_transition: "La reservación cambió de estado. Actualizando…",
  too_early_for_no_show: "Aún no es la hora de la reservación.", forbidden: "No tienes permiso para esta acción.", invalid_party: "Indica al menos una persona.",
};

export function ReceptionBoard({ initial, staffName, isDemo, canOverride, canManage }: { initial: ReceptionData; staffName: string; isDemo: boolean; canOverride: boolean; canManage: boolean }) {
  const [data, setData] = useState(initial);
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const [pending, start] = useTransition();
  const [ask, reasonDialog] = useReason();
  const now = useNow(15000);
  const reload = useCallback(async () => { const r = await loadReception({}); if (r.ok) setData(r.data); }, []);
  const online = useLive(["occupancy", "reservations"], reload);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok?: string) => new Promise<{ ok: boolean; error?: string }>((resolve) => start(async () => {
    const r = await fn();
    setMsg(r.ok ? (ok ? { text: ok, tone: "ok" } : null) : { text: ERR[r.error ?? ""] ?? "No se pudo completar la acción.", tone: "err" });
    await reload();
    resolve(r);
  }));

  const kids = data.visits.reduce((s, v) => s + v.children, 0);
  const adults = data.visits.reduce((s, v) => s + v.adults, 0);
  const cap = data.capacity.children ?? data.capacity.total ?? 0;
  const pct = cap ? Math.min(100, Math.round((kids / cap) * 100)) : 0;

  // walk-in form
  const [w, setW] = useState({ label: "", children: 1, adults: 1, minutes: 60 as number | null });
  const submitWalkIn = async (overrideReason?: string) => {
    const r = await run(() => walkIn({ ...w, overrideReason }), `Ingreso registrado: ${w.label}.`);
    if (r.ok) setW({ label: "", children: 1, adults: 1, minutes: 60 });
    else if (r.error === "capacity_exceeded" && canOverride && !overrideReason) {
      const reason = await ask("Autorizar sobrecupo", "El playroom está lleno. Solo autoriza si es seguro; quedará registrado en auditoría.");
      if (reason) await submitWalkIn(reason);
    }
  };

  return (
    <div className="min-h-dvh bg-[#f3eee5]">
      {reasonDialog}
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-3">
        <Link href="/admin" className="flex items-center gap-2"><NidoMark className="h-8 w-8" /><span className="font-display text-xl">Recepción</span></Link>
        {isDemo && <span className="rounded border border-dashed border-warning/60 bg-[#fbf1dc] px-1.5 text-xs font-semibold uppercase text-warning">Demo</span>}
        <div className="ml-auto flex items-center gap-4 text-sm"><LiveDot online={online} /><span className="text-muted">{staffName}</span></div>
      </header>
      {msg && <p role="status" className={cn("px-4 py-2 text-sm", msg.tone === "ok" ? "bg-ink text-warm-white" : "bg-[#f6e1de] text-danger")}>{msg.text}</p>}

      <div className="grid gap-4 p-4 xl:grid-cols-[1fr_1fr]">
        <div className="space-y-4">
          <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="occ-h">
            <h2 id="occ-h" className="font-display text-2xl">Playroom ahora</h2>
            <div className="mt-3 flex items-end gap-6">
              <p className="font-display text-5xl tabular-nums">{kids}<span className="text-2xl text-muted"> / {cap || "—"}</span></p>
              <p className="pb-2 text-muted">niños · {adults} adultos</p>
            </div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-surface-muted" role="progressbar" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={kids} aria-label="Ocupación de niños">
              <div className={cn("h-full rounded-full transition-all", pct >= 100 ? "bg-danger" : pct >= 75 ? "bg-honey" : "bg-forest")} style={{ width: `${pct}%` }} />
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="walk-h">
            <h2 id="walk-h" className="font-display text-xl">Ingreso sin reservación</h2>
            <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submitWalkIn(); }}>
              <label className="sm:col-span-2 text-sm">Nombre del adulto responsable (solo nombre)
                <input required maxLength={60} value={w.label} onChange={(e) => setW({ ...w, label: e.target.value })} className="mt-1 block h-11 w-full rounded-xl border border-line bg-warm-white px-3" /></label>
              <Counter label="Niños" value={w.children} onChange={(n) => setW({ ...w, children: n })} />
              <Counter label="Adultos" value={w.adults} onChange={(n) => setW({ ...w, adults: n })} />
              <fieldset className="sm:col-span-2">
                <legend className="text-sm">Tiempo</legend>
                <div className="mt-1 flex flex-wrap gap-2">
                  {[60, 90, 120, null].map((m) => (
                    <button type="button" key={String(m)} aria-pressed={w.minutes === m} onClick={() => setW({ ...w, minutes: m })}
                      className={cn("rounded-full border px-4 py-2 text-sm", w.minutes === m ? "border-forest bg-forest text-warm-white" : "border-line")}>{m ? `${m} min` : "Libre"}</button>
                  ))}
                </div>
              </fieldset>
              <Button type="submit" className="sm:col-span-2" loading={pending} disabled={!w.label.trim() || w.children + w.adults === 0}>Registrar ingreso</Button>
            </form>
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="vis-h">
            <h2 id="vis-h" className="font-display text-xl">Dentro del playroom ({data.visits.length})</h2>
            <ul className="mt-3 divide-y divide-line">
              {data.visits.length === 0 && <li className="py-4 text-sm text-muted">Nadie dentro en este momento.</li>}
              {data.visits.map((v) => <VisitRow key={v.id} v={v} now={now} pending={pending}
                onExtend={() => run(() => extendVisit({ visitId: v.id, minutes: 30 }), `+30 min para ${v.label}.`)}
                onCheckout={() => run(() => checkout({ visitId: v.id }), `Salida registrada: ${v.label}.`)} />)}
            </ul>
          </section>
        </div>

        <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="res-h">
          <h2 id="res-h" className="font-display text-2xl">Reservaciones de hoy</h2>
          <ul className="mt-3 space-y-3">
            {data.reservations.length === 0 && <li className="text-sm text-muted">No hay reservaciones para hoy.</li>}
            {data.reservations.map((r) => {
              const wa = whatsappLink(r.contact_phone, `Hola ${r.contact_name.split(" ")[0]}, te escribimos de Nido sobre tu reservación ${r.code}.`);
              return (
                <li key={r.id} className="rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-xl tabular-nums">{fmtTime(r.start_at, "es")}</span>
                    <span className="font-medium">{r.contact_name}</span>
                    <Badge tone={RES_LABEL[r.status]?.[1]} dot>{RES_LABEL[r.status]?.[0] ?? r.status}</Badge>
                    <span className="ml-auto text-xs text-muted">{r.code}</span>
                  </div>
                  <p className="mt-1 text-sm text-muted">{tx(r.type_name, "es")} · {r.children} niños · {r.adults} adultos · hasta {fmtTime(r.end_at, "es")}</p>
                  {r.notes && <p className="mt-1 text-sm">“{r.notes}”</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.status === "pending" && canManage && <>
                      <Button size="sm" onClick={() => run(() => reservationTransition({ reservationId: r.id, to: "confirmed" }), `${r.code} confirmada.`)}>Confirmar</Button>
                      <Button size="sm" variant="ghost" onClick={async () => { const reason = await ask("Rechazar reservación"); if (reason) await run(() => reservationTransition({ reservationId: r.id, to: "rejected", reason })); }}>Rechazar</Button>
                    </>}
                    {r.status === "confirmed" && <>
                      <Button size="sm" onClick={() => run(() => reservationTransition({ reservationId: r.id, to: "checked_in" }), `${r.contact_name} registrada en playroom.`)}>Registrar llegada</Button>
                      <Button size="sm" variant="ghost" onClick={() => run(() => reservationTransition({ reservationId: r.id, to: "no_show" }))}>No asistió</Button>
                    </>}
                    {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-full border border-line px-3 py-1.5 text-sm hover:border-forest">WhatsApp</a>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Counter({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-line px-3 py-2">
      <span className="text-sm">{label}</span>
      <span className="flex items-center gap-2">
        <button type="button" className="h-9 w-9 rounded-full border border-line" onClick={() => onChange(Math.max(0, value - 1))} aria-label={`Menos ${label}`}>−</button>
        <span className="w-6 text-center tabular-nums" aria-live="polite">{value}</span>
        <button type="button" className="h-9 w-9 rounded-full border border-line" onClick={() => onChange(Math.min(60, value + 1))} aria-label={`Más ${label}`}>+</button>
      </span>
    </div>
  );
}

function VisitRow({ v, now, pending, onExtend, onCheckout }: { v: Visit; now: number; pending: boolean; onExtend: () => void; onCheckout: () => void }) {
  const left = v.expected_end_at ? Math.round((new Date(v.expected_end_at).getTime() - now) / 60000) : null;
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{v.label}{v.reservation_code && <span className="ml-2 text-xs text-muted">{v.reservation_code}</span>}{v.over_capacity_override && <span className="ml-2 text-xs text-danger">sobrecupo</span>}</span>
        <span className="text-sm text-muted">{v.children} niños · {v.adults} adultos · entró {fmtTime(v.checked_in_at, "es")}</span>
      </span>
      <span className={cn("rounded-full px-3 py-1 text-sm font-semibold tabular-nums", left === null ? "bg-surface-muted" : left < 0 ? "bg-danger text-warm-white" : left <= 10 ? "bg-honey" : "bg-sage/30")}>
        {left === null ? "Tiempo libre" : left < 0 ? `+${-left} min excedido` : `${left} min`}
      </span>
      <Button size="sm" variant="secondary" disabled={pending} onClick={onExtend}>+30 min</Button>
      <Button size="sm" disabled={pending} onClick={onCheckout}>Salida</Button>
    </li>
  );
}

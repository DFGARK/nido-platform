"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { useReason } from "@/components/staff/useReason";
import { rescheduleReservation } from "@/features/admin/reservations-actions";
import { reservationTransition } from "@/features/staff/reception-actions";
import { localDay, localHHMM, localToIso } from "@/lib/dates";
import { whatsappLink } from "@/lib/integrations/whatsapp";

type R = { id: string; code: string; status: string; start_at: string; end_at: string; children: number; adults: number; contact_name: string; contact_phone: string; durations: number[] };
type To = "confirmed" | "rejected" | "cancelled" | "checked_in" | "completed" | "no_show";
const NEXT: Record<string, [To, string, "primary" | "secondary" | "ghost" | "danger"][]> = {
  pending: [["confirmed", "Confirmar", "primary"], ["rejected", "Rechazar", "secondary"], ["cancelled", "Cancelar", "ghost"]],
  expired: [["confirmed", "Confirmar de todos modos", "primary"], ["cancelled", "Cancelar", "ghost"]],
  confirmed: [["checked_in", "Registrar llegada", "primary"], ["no_show", "No asistió", "secondary"], ["cancelled", "Cancelar", "ghost"]],
  checked_in: [["completed", "Completar", "primary"]],
  in_progress: [["completed", "Completar", "primary"]],
};
const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3";

export function ReservationActions({ r, manage, operate }: { r: R; manage: boolean; operate: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [ask, dialog] = useReason();
  const mins = Math.round((new Date(r.end_at).getTime() - new Date(r.start_at).getTime()) / 60000);
  const canMove = manage && ["pending", "confirmed", "expired"].includes(r.status);
  const wa = whatsappLink(r.contact_phone, `Hola ${r.contact_name.split(" ")[0]}, te escribimos de Nido sobre tu reservación ${r.code}.`);

  const transition = async (to: To) => {
    let reason: string | undefined;
    if (to === "rejected" || to === "cancelled") {
      const v = await ask(to === "rejected" ? "Rechazar reservación" : "Cancelar reservación", "El motivo queda en el historial. Avisa al cliente por WhatsApp o teléfono.");
      if (!v) return; reason = v;
    }
    start(async () => {
      const res = await reservationTransition({ reservationId: r.id, to, reason });
      setMsg(res.ok ? { ok: true, text: "Estado actualizado." } : { ok: false, text: staffError(res.error) });
      if (res.ok) router.refresh();
    });
  };

  const actions = (NEXT[r.status] ?? []).filter(([to]) => manage || (operate && ["checked_in", "completed", "no_show"].includes(to)));
  return (
    <div className="space-y-6">
      {dialog}
      <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>
      <Card title="Acciones">
        <div className="flex flex-wrap gap-2">
          {actions.map(([to, label, v]) => <Button key={to} variant={v} disabled={pending} onClick={() => transition(to)}>{label}</Button>)}
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("soft")}>Escribir por WhatsApp</a>}
        </div>
        {actions.length === 0 && <p className="mt-2 text-sm text-muted">No hay acciones disponibles para este estado.</p>}
      </Card>
      {canMove && (
        <Card title="Cambiar horario o personas">
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault(); const f = new FormData(e.currentTarget);
            start(async () => {
              const res = await rescheduleReservation({ id: r.id, start: localToIso(String(f.get("day")), String(f.get("time"))), minutes: Number(f.get("minutes")),
                children: Number(f.get("children")), adults: Number(f.get("adults")), reason: String(f.get("reason") || "") || undefined });
              setMsg(res.ok ? { ok: true, text: "Reservación actualizada. Avisa al cliente del cambio." } : { ok: false, text: staffError(res.error) });
              if (res.ok) router.refresh();
            });
          }}>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">Fecha<input name="day" type="date" required defaultValue={localDay(new Date(r.start_at))} className={input} /></label>
              <label className="text-sm">Hora<input name="time" type="time" required step={900} defaultValue={localHHMM(r.start_at)} className={input} /></label>
              <label className="text-sm">Duración<select name="minutes" defaultValue={r.durations.includes(mins) ? mins : r.durations[0]} className={input}>
                {r.durations.map((d) => <option key={d} value={d}>{d >= 60 ? `${d / 60} h` : `${d} min`}</option>)}</select></label>
              <span />
              <label className="text-sm">Niños<input name="children" type="number" min={0} max={200} defaultValue={r.children} className={input} /></label>
              <label className="text-sm">Adultos<input name="adults" type="number" min={0} max={200} defaultValue={r.adults} className={input} /></label>
            </div>
            <label className="block text-sm">Motivo (opcional)<input name="reason" maxLength={300} className={input} /></label>
            <p className="text-xs text-muted">Se valida el cupo real: no se permite sobreventa.</p>
            <Button type="submit" loading={pending}>Guardar cambio</Button>
          </form>
        </Card>
      )}
    </div>
  );
}

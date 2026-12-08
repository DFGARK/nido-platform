"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { staffCreateReservation } from "@/features/admin/reservations-actions";
import { getDaySlots, type Slot } from "@/features/reservations/actions";
import { fmtTime, localHHMM, localToIso } from "@/lib/dates";

type T = { id: string; key: string; name: string; durations: number[]; exclusive: boolean; public: boolean; min_children: number; max_children: number; min_adults: number; max_adults: number };
const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3 aria-[invalid=true]:border-danger";
const SLOT: Record<string, string> = { available: "Disponible", limited: "Pocos cupos", full: "Lleno", blocked: "Bloqueado", private_event: "Evento privado", past: "No disponible" };

export function StaffBookingForm({ types, today }: { types: T[]; today: string }) {
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? "");
  const t = types.find((x) => x.key === typeKey);
  const [day, setDay] = useState(today);
  const [minutes, setMinutes] = useState(t?.durations[0] ?? 60);
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState<{ key: string; list: Slot[] } | null>(null);
  const [idem, setIdem] = useState(() => crypto.randomUUID().replace(/-/g, ""));
  const [pending, start] = useTransition();
  const [res, setRes] = useState<{ ok: true; id: string; code: string } | { ok: false; text: string; fields: Record<string, string> } | null>(null);
  const slotKey = `${typeKey}|${day}|${minutes}`;

  useEffect(() => {
    if (!t?.public) return;
    let live = true;
    getDaySlots({ type: typeKey, day, minutes }).then((r) => { if (live) setSlots({ key: slotKey, list: r.ok ? r.data?.slots ?? [] : [] }); });
    return () => { live = false; };
  }, [typeKey, day, minutes, slotKey, t?.public]);
  const list = slots?.key === slotKey ? slots.list : null;

  if (!t) return <p>No hay tipos de reserva activos. Configúralos en Configuración.</p>;
  if (res?.ok) return (
    <Card>
      <p role="status" className="font-display text-2xl">Reserva {res.code} creada</p>
      <div className="mt-4 flex gap-2">
        <Link href={`/admin/reservations/${res.id}`} className="text-forest underline">Ver reserva</Link>
        <button type="button" className="text-forest underline" onClick={() => { setRes(null); setIdem(crypto.randomUUID().replace(/-/g, "")); setTime(""); }}>Crear otra</button>
      </div>
    </Card>
  );
  const fields = res && !res.ok ? res.fields : {};

  return (
    <form className="grid gap-6 lg:grid-cols-2" noValidate onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? "");
      if (!time) { setRes({ ok: false, text: "Elige una hora.", fields: { start: "x" } }); return; }
      start(async () => {
        const r = await staffCreateReservation({ type: typeKey, start: localToIso(day, time), minutes, children: Number(s("children")), adults: Number(s("adults")),
          name: s("name"), phone: s("phone"), email: s("email"), notes: s("notes"), source: s("source") as "phone", confirm: f.get("confirm") === "on", idempotencyKey: idem });
        setRes(r.ok ? { ok: true, id: r.data.reservation_id, code: r.data.code } : { ok: false, text: staffError(r.fields ? Object.values(r.fields)[0] : r.error), fields: r.fields ?? {} });
      });
    }}>
      <Card title="Horario">
        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2 text-sm">Tipo<select value={typeKey} onChange={(e) => { const n = types.find((x) => x.key === e.target.value); setTypeKey(e.target.value); setMinutes(n?.durations[0] ?? 60); setTime(""); }} className={input}>
            {types.map((x) => <option key={x.key} value={x.key}>{x.name}{x.public ? "" : " (interno)"}</option>)}</select></label>
          <label className="text-sm">Fecha<input type="date" required value={day} min={today} onChange={(e) => { setDay(e.target.value); setTime(""); }} className={input} /></label>
          <label className="text-sm">Duración<select value={minutes} onChange={(e) => { setMinutes(Number(e.target.value)); setTime(""); }} className={input}>
            {t.durations.map((d) => <option key={d} value={d}>{d >= 60 ? `${d / 60} h` : `${d} min`}</option>)}</select></label>
          <label className="text-sm">Hora<input type="time" required step={900} value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={fields.start ? true : undefined} className={input} /></label>
        </div>
        {t.public && (
          <div className="mt-4">
            <p className="mb-2 text-sm text-muted">Disponibilidad del día</p>
            {list === null ? <p className="text-sm text-muted">Cargando…</p> : list.length === 0 ? <p className="text-sm text-muted">Cerrado o sin horarios ese día.</p> : (
              <div className="flex flex-wrap gap-2">
                {list.map((sl) => {
                  const hhmm = localHHMM(sl.start); const ok = sl.status === "available" || sl.status === "limited";
                  return <button key={sl.start} type="button" disabled={!ok} aria-pressed={time === hhmm} onClick={() => setTime(hhmm)}
                    className={`rounded-xl border px-3 py-1.5 text-sm ${time === hhmm ? "border-forest bg-forest text-warm-white" : ok ? "border-line bg-warm-white hover:border-forest" : "border-line bg-surface-muted text-muted line-through"}`}>
                    {fmtTime(sl.start, "es")}<span className="sr-only"> {SLOT[sl.status] ?? sl.status}</span>{sl.status === "limited" && <span aria-hidden="true"> ·</span>}
                  </button>;
                })}
              </div>
            )}
          </div>
        )}
      </Card>
      <Card title="Cliente">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">Niños<input name="children" type="number" min={t.min_children} max={t.max_children} defaultValue={Math.max(1, t.min_children)} className={input} /></label>
          <label className="text-sm">Adultos<input name="adults" type="number" min={t.min_adults} max={t.max_adults} defaultValue={Math.max(1, t.min_adults)} className={input} /></label>
          <label className="col-span-2 text-sm">Nombre *<input name="name" required maxLength={120} aria-invalid={fields.name ? true : undefined} className={input} /></label>
          <label className="text-sm">Teléfono *<input name="phone" type="tel" required maxLength={20} aria-invalid={fields.phone ? true : undefined} className={input} /></label>
          <label className="text-sm">Correo<input name="email" type="email" maxLength={160} aria-invalid={fields.email ? true : undefined} className={input} /></label>
          <label className="col-span-2 text-sm">Notas<textarea name="notes" rows={2} maxLength={500} className="mt-1 block w-full rounded-xl border border-line bg-warm-white px-3 py-2" /></label>
          <label className="text-sm">Origen<select name="source" defaultValue="phone" className={input}>
            <option value="phone">Teléfono</option><option value="whatsapp">WhatsApp</option><option value="staff">Recepción</option></select></label>
          <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="confirm" defaultChecked />Confirmar de inmediato</label>
        </div>
        <p role="status" aria-live="polite" className={res && !res.ok ? "mt-4 rounded-xl bg-[#f6e1de] p-3 text-sm text-danger" : "sr-only"}>{res && !res.ok ? res.text : ""}</p>
        <Button type="submit" className="mt-4" loading={pending}>Crear reserva</Button>
      </Card>
    </form>
  );
}

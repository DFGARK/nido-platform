"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, Empty } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { saveWorkshop, setRegistrationStatus } from "@/features/admin/events-actions";
import type { WorkshopRow } from "@/features/admin/events";
import { formatQ, parseQ } from "@/lib/currency";
import { fmtDateTime, fmtTime, localDay, localHHMM, localToIso } from "@/lib/dates";
import { whatsappLink } from "@/lib/integrations/whatsapp";

const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3";
const area = "mt-1 block w-full rounded-xl border border-line bg-warm-white px-3 py-2";
const STATUS: Record<string, [string, "success" | "neutral" | "warning" | "danger"]> = { draft: ["Borrador", "warning"], published: ["Publicado", "success"], cancelled: ["Cancelado", "neutral"] };
const REG: Record<string, string> = { pending: "Pendiente", confirmed: "Confirmada", cancelled: "Cancelada", attended: "Asistió" };

export function WorkshopsManager({ rows, today }: { rows: WorkshopRow[]; today: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string; fields?: Record<string, string> }>, ok: string) => start(async () => {
    const r = await fn(); setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: staffError(r.fields ? Object.values(r.fields)[0] : r.error) }); if (r.ok) setEdit(null);
  });

  const form = (w: WorkshopRow | null) => (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? "");
      const pr = s("price").trim(); const price = pr ? parseQ(pr) : null;
      if (pr && price === null) { setMsg({ ok: false, text: "Revisa el precio." }); return; }
      run(() => saveWorkshop({ id: w?.id ?? null, titleEs: s("titleEs"), titleEn: s("titleEn"), descEs: s("descEs"), descEn: s("descEn"), slug: s("slug"),
        start: localToIso(s("day"), s("from")), end: localToIso(s("day"), s("to")), priceCents: price, capacity: s("cap") ? Number(s("cap")) : null,
        status: s("status") as "draft", blocksPlayroom: f.get("blocks") === "on" }), "Evento guardado.");
    }}>
      <label className="text-sm">Título (español) *<input name="titleEs" required maxLength={120} defaultValue={w?.title_es} className={input} /></label>
      <label className="text-sm">Título (inglés)<input name="titleEn" maxLength={120} defaultValue={w?.title_en} className={input} /></label>
      <label className="text-sm">Descripción (español)<textarea name="descEs" rows={3} maxLength={1200} defaultValue={w?.desc_es} className={area} /></label>
      <label className="text-sm">Descripción (inglés)<textarea name="descEn" rows={3} maxLength={1200} defaultValue={w?.desc_en} className={area} /></label>
      <div className="grid grid-cols-3 gap-3 sm:col-span-2">
        <label className="text-sm">Día<input name="day" type="date" required defaultValue={w ? localDay(new Date(w.starts_at)) : today} className={input} /></label>
        <label className="text-sm">Desde<input name="from" type="time" required defaultValue={w ? localHHMM(w.starts_at) : "10:00"} className={input} /></label>
        <label className="text-sm">Hasta<input name="to" type="time" required defaultValue={w ? localHHMM(w.ends_at) : "11:30"} className={input} /></label>
        <label className="text-sm">Precio (Q)<input name="price" inputMode="decimal" defaultValue={w?.price_cents != null ? (w.price_cents / 100).toFixed(2) : ""} placeholder="Gratis / por confirmar" className={input} /></label>
        <label className="text-sm">Cupo<input name="cap" type="number" min={1} max={1000} defaultValue={w?.capacity ?? ""} placeholder="Sin límite" className={input} /></label>
        <label className="text-sm">Estado<select name="status" defaultValue={w?.status ?? "draft"} className={input}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
      </div>
      <label className="text-sm">Identificador URL<input name="slug" maxLength={80} defaultValue={w?.slug} placeholder="automático" className={input} /></label>
      <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="blocks" defaultChecked={w?.blocks_playroom} />Ocupa el playroom (informativo)</label>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" size="sm" loading={pending}>Guardar</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
    </form>
  );

  return (
    <div className="space-y-4">
      <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>
      {edit === "new" ? <Card title="Nuevo evento público">{form(null)}</Card> : <Button variant="secondary" onClick={() => setEdit("new")}>Nuevo taller o evento</Button>}
      {rows.length === 0 && <Empty>No hay eventos en esta vista.</Empty>}
      {rows.map((w) => (
        <Card key={w.id}>
          {edit === w.id ? form(w) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="flex flex-wrap items-center gap-2 font-display text-xl">{w.title_es}<Badge tone={STATUS[w.status][1]}>{STATUS[w.status][0]}</Badge>{w.is_demo && <Badge tone="warning">Demostración</Badge>}</h3>
                  <p className="text-sm text-muted">{fmtDateTime(w.starts_at, "es")} – {fmtTime(w.ends_at, "es")} · {w.price_cents === null ? "Precio por confirmar" : w.price_cents === 0 ? "Gratis" : formatQ(w.price_cents)}
                    {" · "}{w.capacity ? `${w.taken} / ${w.capacity} inscritos` : `${w.taken} inscritos`}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setOpen(open === w.id ? null : w.id)} aria-expanded={open === w.id}>Inscripciones ({w.registrations.length})</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEdit(w.id)}>Editar</Button>
                </div>
              </div>
              {open === w.id && (
                <ul className="mt-4 divide-y divide-line text-sm">
                  {w.registrations.length === 0 && <li className="py-2 text-muted">Sin inscripciones.</li>}
                  {w.registrations.map((r) => {
                    const wa = whatsappLink(r.contact_phone, `Hola ${r.contact_name.split(" ")[0]}, te escribimos de Nido sobre tu inscripción ${r.code} a ${w.title_es}.`);
                    return (
                      <li key={r.id} className="flex flex-wrap items-center gap-3 py-2">
                        <span className="flex-1">{r.contact_name} · {r.spots} {r.spots === 1 ? "lugar" : "lugares"}<span className="block text-xs text-muted">{r.code} · {r.contact_phone}{r.notes ? ` · ${r.notes}` : ""}</span></span>
                        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="text-forest underline">WhatsApp</a>}
                        <select aria-label={`Estado de ${r.code}`} value={r.status} disabled={pending} className="h-9 rounded-xl border border-line bg-warm-white px-2"
                          onChange={(e) => run(() => setRegistrationStatus({ id: r.id, status: e.target.value as "pending" }), "Inscripción actualizada.")}>
                          {Object.entries(REG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </Card>
      ))}
    </div>
  );
}

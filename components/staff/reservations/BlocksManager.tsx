"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, Empty, Table, td } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { createBlock, deleteBlock } from "@/features/admin/reservations-actions";
import type { BlockRow } from "@/features/admin/reservations";
import { fmtDateTime, localDay, localToIso } from "@/lib/dates";

const KIND: Record<string, string> = { manual: "Manual", maintenance: "Mantenimiento", holiday: "Feriado / cierre", private_event: "Evento privado" };
const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3";

export function BlocksManager({ blocks, resources, today }: { blocks: BlockRow[]; resources: { id: string; name: string }[]; today: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [partial, setPartial] = useState(false);
  return (
    <div className="space-y-6">
      <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>
      {blocks.length === 0 ? <Empty>No hay bloqueos próximos.</Empty> : (
        <Table head={["Desde", "Hasta", "Espacio", "Tipo", "Efecto", "Motivo", "Conflictos", ""]}>
          {blocks.map((b) => (
            <tr key={b.id}>
              <td className={td}>{fmtDateTime(b.starts_at, "es")}</td>
              <td className={td}>{fmtDateTime(b.ends_at, "es")}</td>
              <td className={td}>{b.resource ?? "Todo el negocio"}</td>
              <td className={td}>{KIND[b.kind] ?? b.kind}</td>
              <td className={td}>{b.capacity_reduction ? `−${b.capacity_reduction} cupos` : "Cierre total"}</td>
              <td className={td}>{b.reason ?? "—"}</td>
              <td className={td}>{b.conflicts > 0 ? <Link href={`/admin/reservations?from=${localDay(new Date(b.starts_at))}&to=${localDay(new Date(b.ends_at))}`}><Badge tone="warning">{b.conflicts} reservas</Badge></Link> : "—"}</td>
              <td className={`${td} text-right`}>{b.event ? <span className="text-xs text-muted">De un evento</span> :
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => { if (confirm("¿Quitar este bloqueo? El horario vuelve a estar disponible.")) start(async () => {
                  const r = await deleteBlock({ id: b.id }); setMsg(r.ok ? { ok: true, text: "Bloqueo eliminado." } : { ok: false, text: staffError(r.error) }); }); }}>Quitar</Button>}</td>
            </tr>
          ))}
        </Table>
      )}
      <Card title="Nuevo bloqueo">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => {
          e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); const s = (k: string) => String(f.get(k) ?? "");
          start(async () => {
            const r = await createBlock({ resourceId: s("resource") || null, start: localToIso(s("fromDay"), s("fromTime")), end: localToIso(s("toDay"), s("toTime")),
              kind: s("kind") as "manual", reduction: partial ? Number(s("reduction")) : null, reason: s("reason") });
            setMsg(r.ok ? { ok: true, text: "Bloqueo creado. Revisa si hay reservas en conflicto." } : { ok: false, text: r.fields?.end ? "La fecha final debe ser posterior a la inicial." : staffError(r.fields ? Object.values(r.fields)[0] : r.error) });
            if (r.ok) form.reset();
          });
        }}>
          <label className="text-sm">Desde (día)<input name="fromDay" type="date" required defaultValue={today} className={input} /></label>
          <label className="text-sm">Desde (hora)<input name="fromTime" type="time" required defaultValue="08:00" className={input} /></label>
          <label className="text-sm">Hasta (día)<input name="toDay" type="date" required defaultValue={today} className={input} /></label>
          <label className="text-sm">Hasta (hora)<input name="toTime" type="time" required defaultValue="20:00" className={input} /></label>
          <label className="text-sm">Espacio<select name="resource" className={input}><option value="">Todo el negocio</option>{resources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label className="text-sm">Tipo<select name="kind" className={input}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <fieldset className="text-sm">
            <legend>Efecto</legend>
            <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={partial} onChange={(e) => setPartial(e.target.checked)} />Solo reducir cupo</label>
            {partial && <input name="reduction" type="number" min={1} max={500} defaultValue={5} aria-label="Cupos a reducir" className={input} />}
          </fieldset>
          <label className="text-sm">Motivo *<input name="reason" required minLength={3} maxLength={300} className={input} /></label>
          <div className="sm:col-span-2 lg:col-span-4"><Button type="submit" loading={pending}>Crear bloqueo</Button></div>
        </form>
      </Card>
    </div>
  );
}

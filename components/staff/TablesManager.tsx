"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Table, td } from "@/components/staff/ui";
import { fmtDate } from "@/lib/dates";
import { createArea, createTable, rotateToken, updateTable } from "@/features/admin/tables-actions";

type T = { id: string; label: string; capacity: number; area_id: string | null; active: boolean; service_status: string; url: string; token_rotated_at: string; open: boolean };
const STATUS: Record<string, string> = { available: "Disponible", needs_cleaning: "Limpieza", out_of_service: "Fuera de servicio", reserved: "Reservada" };

export function TablesManager({ tables, areas, manage }: { tables: T[]; areas: { id: string; name: string }[]; manage: boolean }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    const r = await fn(); setErr(r.ok ? null : r.error === "invalid_input" ? "Revisa los datos." : r.error?.includes("unique") || r.error === "duplicate" ? "Ya existe una mesa con ese nombre." : "No se pudo guardar.");
    if (r.ok) setEdit(null);
  });
  return (
    <div className="space-y-6">
      {err && <p role="alert" className="rounded-xl bg-[#f6e1de] p-3 text-sm text-danger">{err}</p>}
      <Table head={["Mesa", "Área", "Capacidad", "Estado", "QR", "Enlace rotado", ""]}>
        {tables.map((t) => edit === t.id ? (
          <tr key={t.id}><td colSpan={7} className="p-3">
            <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
              run(() => updateTable({ id: t.id, label: String(f.get("label")), capacity: Number(f.get("capacity")), areaId: (f.get("area") as string) || null, active: f.get("active") === "on" })); }}>
              <label className="text-sm">Nombre<input name="label" defaultValue={t.label} maxLength={20} required className="mt-1 block h-10 w-24 rounded-xl border border-line bg-warm-white px-3" /></label>
              <label className="text-sm">Capacidad<input name="capacity" type="number" min={1} max={50} defaultValue={t.capacity} className="mt-1 block h-10 w-20 rounded-xl border border-line bg-warm-white px-3" /></label>
              <label className="text-sm">Área<select name="area" defaultValue={t.area_id ?? ""} className="mt-1 block h-10 rounded-xl border border-line bg-warm-white px-3"><option value="">Sin área</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="active" defaultChecked={t.active} />Activa</label>
              <Button type="submit" size="sm" loading={pending}>Guardar</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button>
            </form>
          </td></tr>
        ) : (
          <tr key={t.id} className={t.active ? "" : "text-muted"}>
            <td className={`${td} font-display text-xl`}>{t.label}</td>
            <td className={td}>{areas.find((a) => a.id === t.area_id)?.name ?? "—"}</td>
            <td className={td}>{t.capacity}</td>
            <td className={td}>{t.active ? (t.open ? "Abierta" : STATUS[t.service_status]) : "Inactiva"}</td>
            <td className={td}>
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/staff/qr/${t.id}?format=svg`} alt={`QR de la mesa ${t.label}`} className="h-14 w-14 rounded bg-white" />
                <span className="flex flex-col text-xs">
                  <a className="text-forest underline" href={`/api/staff/qr/${t.id}?format=png`} download>PNG</a>
                  <a className="text-forest underline" href={`/api/staff/qr/${t.id}?format=svg`} download>SVG</a>
                  <a className="text-forest underline" href={t.url} target="_blank" rel="noopener noreferrer">Probar</a>
                </span>
              </div>
            </td>
            <td className={td}>{fmtDate(t.token_rotated_at, "es", { dateStyle: "medium" })}</td>
            <td className={`${td} text-right`}>{manage && <span className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setEdit(t.id)}>Editar</Button>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => { if (confirm(`¿Generar un QR nuevo para ${t.label}? El QR impreso actual dejará de funcionar.`)) run(() => rotateToken({ id: t.id })); }}>Nuevo QR</Button>
            </span>}</td>
          </tr>
        ))}
      </Table>
      {manage && (
        <div className="grid gap-4 md:grid-cols-2">
          <form className="rounded-[20px] border border-line bg-surface p-5" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
            run(() => createTable({ label: String(f.get("label")), capacity: Number(f.get("capacity")), areaId: (f.get("area") as string) || null })); e.currentTarget.reset(); }}>
            <h2 className="font-display text-xl">Agregar mesa</h2>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label className="text-sm">Nombre<input name="label" required maxLength={20} placeholder="M11" className="mt-1 block h-10 w-24 rounded-xl border border-line bg-warm-white px-3" /></label>
              <label className="text-sm">Capacidad<input name="capacity" type="number" min={1} max={50} defaultValue={4} className="mt-1 block h-10 w-20 rounded-xl border border-line bg-warm-white px-3" /></label>
              <label className="text-sm">Área<select name="area" className="mt-1 block h-10 rounded-xl border border-line bg-warm-white px-3"><option value="">Sin área</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              <Button type="submit" size="sm" loading={pending}>Agregar</Button>
            </div>
          </form>
          <form className="rounded-[20px] border border-line bg-surface p-5" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => createArea({ name: String(f.get("name")) })); e.currentTarget.reset(); }}>
            <h2 className="font-display text-xl">Agregar área</h2>
            <div className="mt-3 flex items-end gap-3">
              <label className="text-sm">Nombre<input name="name" required maxLength={40} placeholder="Terraza" className="mt-1 block h-10 w-48 rounded-xl border border-line bg-warm-white px-3" /></label>
              <Button type="submit" size="sm" loading={pending}>Agregar</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, Empty } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { saveModifier, saveModifierGroup } from "@/features/admin/menu-actions";
import type { AdminModifierGroup } from "@/features/admin/menu";
import { formatQ, parseQ } from "@/lib/currency";

const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3";
type Mod = AdminModifierGroup["modifiers"][number];

export function ModifiersManager({ groups }: { groups: AdminModifierGroup[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null); // "g:<id>", "g:new", "m:<id>", "m:new:<groupId>"
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => start(async () => {
    const r = await fn();
    setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: staffError(r.error) });
    if (r.ok) setEditing(null);
  });

  const groupForm = (g: AdminModifierGroup | null) => (
    <form className="grid gap-3 rounded-2xl border border-line bg-warm-white p-4 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      run(() => saveModifierGroup({ id: g?.id ?? null, kind: f.get("kind") as "variant", nameEs: String(f.get("nameEs")), nameEn: String(f.get("nameEn")),
        min: Number(f.get("min")), max: Number(f.get("max")), active: f.get("active") === "on" }), "Grupo guardado.");
    }}>
      <label className="text-sm">Nombre (español)<input name="nameEs" required maxLength={120} defaultValue={g?.name_es} className={input} /></label>
      <label className="text-sm">Nombre (inglés)<input name="nameEn" maxLength={120} defaultValue={g?.name_en} className={input} /></label>
      <label className="text-sm">Tipo<select name="kind" defaultValue={g?.kind ?? "variant"} className={input}><option value="variant">Variante (elegir una)</option><option value="addon">Extra (opcional)</option></select></label>
      <div className="flex gap-3">
        <label className="flex-1 text-sm">Mínimo<input name="min" type="number" min={0} max={20} defaultValue={g?.min_select ?? 1} className={input} /></label>
        <label className="flex-1 text-sm">Máximo<input name="max" type="number" min={1} max={20} defaultValue={g?.max_select ?? 1} className={input} /></label>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={g?.active ?? true} />Activo</label>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" size="sm" loading={pending}>Guardar</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button></div>
    </form>
  );

  const modForm = (groupId: string, m: Mod | null) => (
    <form className="flex flex-wrap items-end gap-3 rounded-xl bg-warm-white p-3" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      const raw = String(f.get("price")).trim(); const neg = raw.startsWith("-"); const c = parseQ(raw.replace(/^[-+]/, "") || "0");
      if (c === null) { setMsg({ ok: false, text: "Escribe un precio válido, por ejemplo 5 o -2.50." }); return; }
      run(() => saveModifier({ id: m?.id ?? null, groupId, nameEs: String(f.get("nameEs")), nameEn: String(f.get("nameEn")), priceDeltaCents: neg ? -c : c,
        isDefault: f.get("def") === "on", soldOut: f.get("soldOut") === "on", active: f.get("active") === "on" }), "Opción guardada.");
    }}>
      <label className="text-sm">Español<input name="nameEs" required maxLength={120} defaultValue={m?.name_es} className={`${input} w-40`} /></label>
      <label className="text-sm">Inglés<input name="nameEn" maxLength={120} defaultValue={m?.name_en} className={`${input} w-40`} /></label>
      <label className="text-sm">Precio extra (Q)<input name="price" inputMode="decimal" defaultValue={m ? (m.price_delta_cents / 100).toFixed(2) : "0.00"} className={`${input} w-28`} /></label>
      <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="def" defaultChecked={m?.is_default} />Predeterminada</label>
      <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="soldOut" defaultChecked={m?.sold_out} />Agotada</label>
      <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="active" defaultChecked={m?.active ?? true} />Activa</label>
      <Button type="submit" size="sm" loading={pending}>Guardar</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
    </form>
  );

  return (
    <div className="space-y-5">
      <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>
      {editing === "g:new" ? groupForm(null) : <Button variant="secondary" onClick={() => setEditing("g:new")}>Nuevo grupo</Button>}
      {groups.length === 0 && <Empty>Aún no hay grupos de opciones.</Empty>}
      {groups.map((g) => (
        <Card key={g.id} className={g.active ? "" : "opacity-70"}>
          {editing === `g:${g.id}` ? groupForm(g) : (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-xl">{g.name_es}<Badge tone={g.kind === "variant" ? "sage" : "honey"}>{g.kind === "variant" ? "Variante" : "Extra"}</Badge>{!g.active && <Badge>Inactivo</Badge>}</h2>
                <p className="text-xs text-muted">Elegir {g.min_select === g.max_select ? g.min_select : `de ${g.min_select} a ${g.max_select}`} · usado en {g.products} productos</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setEditing(`g:${g.id}`)}>Editar grupo</Button>
            </div>
          )}
          <ul className="divide-y divide-line">
            {g.modifiers.map((m) => (
              <li key={m.id} className="py-2">
                {editing === `m:${m.id}` ? modForm(g.id, m) : (
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className={`flex-1 ${m.active ? "" : "text-muted line-through"}`}>{m.name_es}{m.name_en && <span className="text-muted"> / {m.name_en}</span>}</span>
                    {m.is_default && <Badge tone="sage">Predeterminada</Badge>}
                    {m.sold_out && <Badge tone="danger">Agotada</Badge>}
                    <span className="w-20 text-right tabular-nums">{m.price_delta_cents ? (m.price_delta_cents > 0 ? "+" : "") + formatQ(m.price_delta_cents) : "—"}</span>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(`m:${m.id}`)} aria-label={`Editar ${m.name_es}`}>Editar</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-2">{editing === `m:new:${g.id}` ? modForm(g.id, null) : <Button size="sm" variant="ghost" onClick={() => setEditing(`m:new:${g.id}`)}>+ Agregar opción</Button>}</div>
        </Card>
      ))}
    </div>
  );
}

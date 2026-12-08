"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, Empty } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { UNIT_LABEL } from "@/components/staff/labels";
import { saveRecipe } from "@/features/admin/inventory-actions";
import type { InvItem, Recipe } from "@/features/admin/inventory";

type Line = { itemId: string; quantity: string };

export function RecipesEditor({ recipes, items, manage }: { recipes: Recipe[]; items: InvItem[]; manage: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<{ productId: string; notes: string; lines: Line[] } | null>(null);
  const name = (id: string) => items.find((i) => i.id === id);
  if (items.length === 0) return <Empty>Primero registra insumos en Existencias.</Empty>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Cantidad de cada insumo que consume una unidad vendida del producto. Se descuenta automáticamente si “Descuento por receta” está activo.</p>
      <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>
      {recipes.map((r) => (
        <Card key={r.product_id}>
          {edit?.productId === r.product_id ? (
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault();
              const ingredients = edit.lines.filter((l) => l.itemId && Number(l.quantity) > 0).map((l) => ({ itemId: l.itemId, quantity: Number(l.quantity) }));
              start(async () => { const res = await saveRecipe({ productId: r.product_id, notes: edit.notes, ingredients });
                setMsg(res.ok ? { ok: true, text: "Receta guardada." } : { ok: false, text: staffError(res.error) }); if (res.ok) setEdit(null); }); }}>
              <h3 className="font-medium">{r.product}</h3>
              {edit.lines.map((l, n) => (
                <div key={n} className="flex flex-wrap items-end gap-2">
                  <label className="text-sm">Insumo<select value={l.itemId} onChange={(e) => setEdit({ ...edit, lines: edit.lines.map((x, j) => (j === n ? { ...x, itemId: e.target.value } : x)) })}
                    className="mt-1 block h-10 rounded-xl border border-line bg-warm-white px-3"><option value="">—</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
                  <label className="text-sm">Cantidad{l.itemId && ` (${UNIT_LABEL[name(l.itemId)?.unit ?? ""] ?? ""})`}<input type="number" min={0} step="any" value={l.quantity}
                    onChange={(e) => setEdit({ ...edit, lines: edit.lines.map((x, j) => (j === n ? { ...x, quantity: e.target.value } : x)) })} className="mt-1 block h-10 w-28 rounded-xl border border-line bg-warm-white px-3" /></label>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setEdit({ ...edit, lines: edit.lines.filter((_, j) => j !== n) })}>Quitar</Button>
                </div>
              ))}
              <Button type="button" size="sm" variant="secondary" onClick={() => setEdit({ ...edit, lines: [...edit.lines, { itemId: "", quantity: "" }] })}>Agregar insumo</Button>
              <label className="block text-sm">Notas<input value={edit.notes} maxLength={500} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} className="mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3" /></label>
              <div className="flex gap-2"><Button type="submit" size="sm" loading={pending}>Guardar receta</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex-1"><span className="font-medium">{r.product}</span>
                <span className="block text-xs text-muted">{r.ingredients.length ? r.ingredients.map((g) => `${name(g.item_id)?.name ?? "?"} ${g.quantity} ${UNIT_LABEL[name(g.item_id)?.unit ?? ""] ?? ""}`).join(" · ") : "Sin receta"}</span></span>
              {r.ingredients.length > 0 && <Badge tone="sage">Receta</Badge>}
              {manage && <Button size="sm" variant="ghost" onClick={() => setEdit({ productId: r.product_id, notes: r.notes ?? "", lines: r.ingredients.length ? r.ingredients.map((g) => ({ itemId: g.item_id, quantity: String(g.quantity) })) : [{ itemId: "", quantity: "" }] })}>
                {r.ingredients.length ? "Editar" : "Crear receta"}</Button>}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

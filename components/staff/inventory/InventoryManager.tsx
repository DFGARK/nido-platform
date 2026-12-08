"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, Empty, Table, td } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { UNIT_LABEL } from "@/components/staff/labels";
import { recordMovement, saveItem, saveSupplier } from "@/features/admin/inventory-actions";
import type { InvItem, InvProduct } from "@/features/admin/inventory";
import { formatQ, parseQ } from "@/lib/currency";

const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3";
type Supplier = { id: string; name: string; contact: string | null; notes: string | null; active: boolean };
type Target = { itemId: string | null; productId: string | null; name: string; unit: string };

export function InventoryManager({ items, products, suppliers, manage }: { items: InvItem[]; products: InvProduct[]; suppliers: Supplier[]; manage: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [move, setMove] = useState<Target | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string; fields?: Record<string, string> }>, ok: string, after?: () => void) => start(async () => {
    const r = await fn(); setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: staffError(r.fields ? Object.values(r.fields)[0] : r.error) }); if (r.ok) { setEdit(null); after?.(); }
  });
  const low = items.filter((i) => i.active && i.quantity <= i.min_quantity);

  const itemForm = (it: InvItem | null) => (
    <form className="grid gap-3 sm:grid-cols-4" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? "").trim();
      const cost = s("cost") ? parseQ(s("cost")) : null; if (s("cost") && cost === null) { setMsg({ ok: false, text: "Revisa el costo." }); return; }
      run(() => saveItem({ id: it?.id ?? null, name: s("name"), unit: s("unit") as "g", minQuantity: Number(s("min") || 0), unitCostCents: cost, supplierId: s("supplier") || null,
        allowNegative: f.get("neg") === "on", active: f.get("active") === "on", initialQuantity: it ? undefined : Number(s("initial") || 0) }), "Insumo guardado.");
    }}>
      <label className="text-sm sm:col-span-2">Nombre<input name="name" required maxLength={80} defaultValue={it?.name} className={input} /></label>
      <label className="text-sm">Unidad<select name="unit" defaultValue={it?.unit ?? "unit"} className={input}>{Object.entries(UNIT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="text-sm">Mínimo<input name="min" type="number" min={0} step="any" defaultValue={it?.min_quantity ?? 0} className={input} /></label>
      {!it && <label className="text-sm">Existencia inicial<input name="initial" type="number" min={0} step="any" defaultValue={0} className={input} /></label>}
      <label className="text-sm">Costo unitario (Q)<input name="cost" inputMode="decimal" defaultValue={it?.unit_cost_cents != null ? (it.unit_cost_cents / 100).toFixed(2) : ""} className={input} /></label>
      <label className="text-sm">Proveedor<select name="supplier" defaultValue={it?.supplier_id ?? ""} className={input}><option value="">—</option>{suppliers.filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="neg" defaultChecked={it?.allow_negative} />Permitir negativo</label>
      <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="active" defaultChecked={it?.active ?? true} />Activo</label>
      <div className="flex gap-2 sm:col-span-4"><Button type="submit" size="sm" loading={pending}>Guardar</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
    </form>
  );

  return (
    <div className="space-y-8">
      <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>
      {low.length > 0 && <p className="rounded-xl border border-[#ecd6a6] bg-[#f8ecd2] p-3 text-sm text-warning">Stock bajo: {low.map((i) => i.name).join(", ")}</p>}

      {move && (
        <Card title={`Registrar movimiento: ${move.name}`}>
          <form className="grid gap-3 sm:grid-cols-4" onSubmit={(e) => {
            e.preventDefault(); const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? "").trim();
            const cost = s("cost") ? parseQ(s("cost")) : null;
            run(() => recordMovement({ itemId: move.itemId, productId: move.productId, kind: s("kind") as "purchase", quantity: Number(s("qty")), reason: s("reason"), unitCostCents: cost }),
              "Movimiento registrado.", () => setMove(null));
          }}>
            <label className="text-sm">Tipo<select name="kind" className={input}>
              <option value="purchase">Compra (+)</option><option value="waste">Merma (−)</option><option value="adjustment">Ajuste (±)</option><option value="return">Devolución (±)</option><option value="correction">Corrección (±)</option></select></label>
            <label className="text-sm">Cantidad ({UNIT_LABEL[move.unit] ?? move.unit})<input name="qty" type="number" step="any" required className={input} /></label>
            {move.itemId && <label className="text-sm">Costo unitario (Q)<input name="cost" inputMode="decimal" className={input} /></label>}
            <label className="text-sm">Motivo<input name="reason" maxLength={300} placeholder="Obligatorio en ajustes y mermas" className={input} /></label>
            <p className="text-xs text-muted sm:col-span-4">En ajustes y correcciones usa un número negativo para restar.</p>
            <div className="flex gap-2 sm:col-span-4"><Button type="submit" size="sm" loading={pending}>Registrar</Button><Button type="button" size="sm" variant="ghost" onClick={() => setMove(null)}>Cancelar</Button></div>
          </form>
        </Card>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between"><h2 className="font-display text-2xl">Insumos</h2>{manage && edit !== "new" && <Button size="sm" variant="secondary" onClick={() => setEdit("new")}>Nuevo insumo</Button>}</div>
        {edit === "new" && <Card>{itemForm(null)}</Card>}
        {items.length === 0 ? <Empty>Sin insumos registrados.</Empty> : (
          <Table head={["Insumo", "Existencia", "Mínimo", "Costo", "Proveedor", ""]}>
            {items.map((it) => edit === it.id ? <tr key={it.id}><td colSpan={6} className="p-4">{itemForm(it)}</td></tr> : (
              <tr key={it.id} className={it.active ? "" : "text-muted"}>
                <td className={td}>{it.name}{it.is_demo && <span className="ml-2"><Badge tone="warning">Demo</Badge></span>}</td>
                <td className={`${td} tabular-nums`}>{it.quantity} {UNIT_LABEL[it.unit]} {it.active && it.quantity <= it.min_quantity && <Badge tone={it.quantity <= 0 ? "danger" : "warning"}>{it.quantity <= 0 ? "Agotado" : "Bajo"}</Badge>}</td>
                <td className={`${td} tabular-nums`}>{it.min_quantity}</td>
                <td className={`${td} tabular-nums`}>{formatQ(it.unit_cost_cents)}</td>
                <td className={td}>{it.supplier ?? "—"}</td>
                <td className={`${td} text-right`}>{manage && <span className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setMove({ itemId: it.id, productId: null, name: it.name, unit: it.unit })}>Movimiento</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEdit(it.id)}>Editar</Button></span>}</td>
              </tr>
            ))}
          </Table>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl">Productos con existencias</h2>
        <p className="text-sm text-muted">Productos del menú con “Controlar existencias” activo. Se marcan agotados al llegar a cero.</p>
        {products.length === 0 ? <Empty>Ningún producto controla existencias. Actívalo en la ficha del producto.</Empty> : (
          <Table head={["Producto", "Existencia", "Mínimo", ""]}>
            {products.map((p) => (
              <tr key={p.id}>
                <td className={td}>{p.name} {p.sold_out && <Badge tone="danger">Agotado</Badge>}</td>
                <td className={`${td} tabular-nums`}>{p.stock_qty ?? 0}</td>
                <td className={`${td} tabular-nums`}>{p.stock_min ?? "—"}</td>
                <td className={`${td} text-right`}>{manage && <Button size="sm" variant="ghost" onClick={() => setMove({ itemId: null, productId: p.id, name: p.name, unit: "unit" })}>Movimiento</Button>}</td>
              </tr>
            ))}
          </Table>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between"><h2 className="font-display text-2xl">Proveedores</h2>{manage && edit !== "s:new" && <Button size="sm" variant="secondary" onClick={() => setEdit("s:new")}>Nuevo proveedor</Button>}</div>
        <Card>
          <ul className="divide-y divide-line text-sm">
            {[...(edit === "s:new" ? [null] : []), ...suppliers].map((x) => edit === (x ? `s:${x.id}` : "s:new") ? (
              <li key={x?.id ?? "new"} className="py-3">
                <form className="grid gap-3 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
                  run(() => saveSupplier({ id: x?.id ?? null, name: String(f.get("name")), contact: String(f.get("contact") ?? ""), notes: String(f.get("notes") ?? ""), active: f.get("active") === "on" }), "Proveedor guardado."); }}>
                  <label className="text-sm">Nombre<input name="name" required maxLength={120} defaultValue={x?.name} className={input} /></label>
                  <label className="text-sm">Contacto<input name="contact" maxLength={200} defaultValue={x?.contact ?? ""} className={input} /></label>
                  <label className="text-sm">Notas<input name="notes" maxLength={500} defaultValue={x?.notes ?? ""} className={input} /></label>
                  <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="active" defaultChecked={x?.active ?? true} />Activo</label>
                  <div className="flex gap-2 sm:col-span-4"><Button type="submit" size="sm" loading={pending}>Guardar</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
                </form>
              </li>
            ) : x && (
              <li key={x.id} className="flex items-center gap-3 py-2">
                <span className={`flex-1 ${x.active ? "" : "text-muted line-through"}`}>{x.name}<span className="block text-xs text-muted">{[x.contact, x.notes].filter(Boolean).join(" · ")}</span></span>
                {manage && <Button size="sm" variant="ghost" onClick={() => setEdit(`s:${x.id}`)}>Editar</Button>}
              </li>
            ))}
            {suppliers.length === 0 && edit !== "s:new" && <li className="py-2 text-muted">Sin proveedores.</li>}
          </ul>
        </Card>
      </section>
    </div>
  );
}

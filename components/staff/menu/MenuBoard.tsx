"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Empty } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { deleteCategory, saveCategory, setFeatured, setProductStatus, setSoldOut } from "@/features/admin/menu-actions";
import type { AdminCategory, AdminProductRow } from "@/features/admin/menu";
import { formatQ } from "@/lib/currency";

const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3";
const STATUS = { active: "Activo", inactive: "Inactivo", archived: "Archivado" } as const;

export function MenuBoard({ categories, products, manage }: { categories: AdminCategory[]; products: AdminProductRow[]; manage: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editCat, setEditCat] = useState<string | "new" | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string, after?: () => void) => start(async () => {
    const r = await fn();
    setMsg(r.ok ? (okText ? { ok: true, text: okText } : null) : { ok: false, text: staffError(r.error) });
    if (r.ok) after?.();
  });

  const catForm = (c: AdminCategory | null) => (
    <form className="space-y-3 rounded-2xl border border-line bg-warm-white p-4" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      run(() => saveCategory({ id: c?.id ?? null, nameEs: String(f.get("nameEs")), nameEn: String(f.get("nameEn")), descEs: String(f.get("descEs")),
        descEn: String(f.get("descEn")), slug: String(f.get("slug")), sortOrder: Number(f.get("sort")) || 0, visible: f.get("visible") === "on" }),
        "Categoría guardada.", () => setEditCat(null));
    }}>
      <label className="block text-sm">Nombre (español)<input name="nameEs" required maxLength={120} defaultValue={c?.name_es} className={input} /></label>
      <label className="block text-sm">Nombre (inglés)<input name="nameEn" maxLength={120} defaultValue={c?.name_en} className={input} /></label>
      <label className="block text-sm">Descripción (español)<input name="descEs" maxLength={400} defaultValue={c?.desc_es} className={input} /></label>
      <label className="block text-sm">Descripción (inglés)<input name="descEn" maxLength={400} defaultValue={c?.desc_en} className={input} /></label>
      <div className="flex gap-3">
        <label className="block flex-1 text-sm">Identificador URL<input name="slug" maxLength={60} defaultValue={c?.slug} placeholder="automático" className={input} /></label>
        <label className="block w-20 text-sm">Orden<input name="sort" type="number" min={0} max={9999} defaultValue={c?.sort_order ?? categories.length + 1} className={input} /></label>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="visible" defaultChecked={c?.visible ?? true} />Visible en el menú</label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={pending}>Guardar</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setEditCat(null)}>Cancelar</Button>
        {c && c.products === 0 && <Button type="button" size="sm" variant="ghost" className="text-danger" disabled={pending}
          onClick={() => { if (confirm(`¿Eliminar la categoría ${c.name_es}?`)) run(() => deleteCategory({ id: c.id }), "Categoría eliminada.", () => setEditCat(null)); }}>Eliminar</Button>}
      </div>
    </form>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm lg:col-span-2 ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>
      <aside className="space-y-3">
        <h2 className="font-display text-xl">Categorías</h2>
        <ul className="space-y-1">
          {categories.map((c) => (
            <li key={c.id}>
              {editCat === c.id ? catForm(c) : (
                <div className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 hover:bg-surface-muted">
                  <a href={`#cat-${c.id}`} className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.name_es}</span>
                    <span className="text-xs text-muted">{c.products} {c.products === 1 ? "producto" : "productos"}{!c.visible && " · oculta"}</span>
                  </a>
                  {manage && <Button size="sm" variant="ghost" onClick={() => setEditCat(c.id)} aria-label={`Editar categoría ${c.name_es}`}>Editar</Button>}
                </div>
              )}
            </li>
          ))}
        </ul>
        {manage && (editCat === "new" ? catForm(null) : <Button size="sm" variant="secondary" onClick={() => setEditCat("new")}>Agregar categoría</Button>)}
      </aside>

      <div className="space-y-8">
        {products.length === 0 && <Empty>No hay productos que coincidan.</Empty>}
        {categories.map((c) => {
          const items = products.filter((p) => p.category_id === c.id);
          if (!items.length) return null;
          return (
            <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-24">
              <h2 className="mb-3 flex items-center gap-2 font-display text-2xl">{c.name_es}{!c.visible && <Badge>Oculta</Badge>}</h2>
              <ul className="divide-y divide-line overflow-hidden rounded-[20px] border border-line bg-surface">
                {items.map((p) => (
                  <li key={p.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 ${p.status !== "active" ? "bg-surface-muted/50" : ""}`}>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {manage ? <Link href={`/admin/menu/products/${p.id}`} className="hover:underline">{p.name_es}</Link> : p.name_es}
                        {p.featured && <Badge tone="honey">Destacado</Badge>}
                        {p.sold_out && <Badge tone="danger" dot>Agotado</Badge>}
                        {p.status !== "active" && <Badge>{STATUS[p.status as keyof typeof STATUS]}</Badge>}
                        {!p.name_en && <Badge tone="warning">Falta inglés</Badge>}
                      </p>
                      <p className="text-xs text-muted">
                        {[p.station && `Estación: ${p.station}`, p.groups && `${p.groups} ${p.groups === 1 ? "grupo" : "grupos"} de opciones`, p.allergens && `${p.allergens} ${p.allergens === 1 ? "alérgeno" : "alérgenos"}`,
                          p.windows && "Horario limitado", p.track_stock && `Stock: ${p.stock_qty ?? 0}`].filter(Boolean).join(" · ") || "Sin opciones"}
                      </p>
                    </div>
                    <span className="w-24 text-right font-medium tabular-nums">{formatQ(p.price_cents)}</span>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" aria-label={`${p.name_es} disponible`} checked={!p.sold_out} disabled={pending || p.status === "archived"}
                        onChange={(e) => run(() => setSoldOut({ id: p.id, soldOut: !e.target.checked }), e.target.checked ? `${p.name_es} disponible.` : `${p.name_es} marcado como agotado.`)} />
                      <span aria-hidden="true">Disponible</span>
                    </label>
                    {manage && <>
                      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setFeatured({ id: p.id, featured: !p.featured }))}
                        aria-pressed={p.featured}>{p.featured ? "Quitar destacado" : "Destacar"}</Button>
                      <select aria-label={`Estado de ${p.name_es}`} value={p.status} disabled={pending} className="h-9 rounded-xl border border-line bg-warm-white px-2 text-sm"
                        onChange={(e) => run(() => setProductStatus({ id: p.id, status: e.target.value as keyof typeof STATUS }), "Estado actualizado.")}>
                        {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </>}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

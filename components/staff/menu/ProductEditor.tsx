"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { saveProduct } from "@/features/admin/menu-actions";
import type { ProductEditorData } from "@/features/admin/menu";
import { parseQ } from "@/lib/currency";

const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3 aria-[invalid=true]:border-danger";
const area = "mt-1 block w-full rounded-xl border border-line bg-warm-white px-3 py-2";
const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
type Level = "contains" | "may_contain";
type Win = { weekday: number; start: string; end: string };

export function ProductEditor({ data }: { data: ProductEditorData }) {
  const p = data.product;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [allergens, setAllergens] = useState<Record<string, Level>>(() => Object.fromEntries((p?.allergens ?? []).map((a) => [a.id, a.level])));
  const [groups, setGroups] = useState<string[]>(p?.groups ?? []);
  const [windows, setWindows] = useState<Win[]>(p?.windows ?? []);
  const [track, setTrack] = useState(p?.track_stock ?? false);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "");
    const price = parseQ(s("price"));
    if (price === null) { setFields({ priceCents: "invalid" }); setMsg({ ok: false, text: "Escribe un precio válido, por ejemplo 25 o 25.50." }); return; }
    const num = (k: string) => (s(k).trim() === "" ? null : Number(s(k)));
    start(async () => {
      const r = await saveProduct({
        id: p?.id ?? null, categoryId: s("category"), stationId: s("station") || null,
        nameEs: s("nameEs"), nameEn: s("nameEn"), descEs: s("descEs"), descEn: s("descEn"), ingEs: s("ingEs"), ingEn: s("ingEn"),
        slug: s("slug"), sku: s("sku"), priceCents: price, status: s("status") as "active", featured: f.get("featured") === "on",
        soldOut: f.get("soldOut") === "on", tags: s("tags").split(",").map((t) => t.trim()).filter(Boolean),
        sortOrder: Number(s("sort")) || 0, trackStock: track, stockQty: track ? num("stockQty") : null, stockMin: track ? num("stockMin") : null,
        allergens: Object.entries(allergens).map(([id, level]) => ({ id, level })), groups, windows,
      });
      if (r.ok) {
        setFields({}); setMsg({ ok: true, text: "Producto guardado." });
        if (!p) router.replace(`/admin/menu/products/${r.data.id}`); else router.refresh();
      } else {
        setFields(r.fields ?? {}); setMsg({ ok: false, text: staffError(r.error) });
      }
    });
  };
  const inv = (k: string) => (fields[k] ? true : undefined);

  return (
    <form onSubmit={submit} className="grid gap-6 xl:grid-cols-[1fr_360px]" noValidate>
      <div className="space-y-6">
        <Card title="Información">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm">Nombre (español) *<input name="nameEs" required maxLength={120} defaultValue={p?.name.es} aria-invalid={inv("nameEs")} className={input} /></label>
            <label className="text-sm">Nombre (inglés)<input name="nameEn" maxLength={120} defaultValue={p?.name.en} className={input} /></label>
            <label className="text-sm">Descripción (español)<textarea name="descEs" rows={3} maxLength={600} defaultValue={p?.description.es} className={area} /></label>
            <label className="text-sm">Descripción (inglés)<textarea name="descEn" rows={3} maxLength={600} defaultValue={p?.description.en} className={area} /></label>
            <label className="text-sm">Ingredientes (español)<textarea name="ingEs" rows={2} maxLength={600} defaultValue={p?.ingredients.es} className={area} /></label>
            <label className="text-sm">Ingredientes (inglés)<textarea name="ingEn" rows={2} maxLength={600} defaultValue={p?.ingredients.en} className={area} /></label>
            <label className="text-sm">Etiquetas (separadas por coma)<input name="tags" maxLength={300} defaultValue={p?.tags.join(", ")} placeholder="vegetariano, sin cafeína" className={input} /></label>
            <label className="text-sm">Identificador URL<input name="slug" maxLength={80} defaultValue={p?.slug} placeholder="automático" className={input} /></label>
          </div>
        </Card>

        <Card title="Alérgenos">
          <p className="mb-3 text-sm text-muted">Confirma cada alérgeno con cocina. Esta información se muestra a los clientes.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.allergens.map((a) => (
              <label key={a.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2 text-sm">
                <span>{a.name}</span>
                <select value={allergens[a.id] ?? ""} className="h-9 rounded-lg border border-line bg-warm-white px-2" aria-label={`Alérgeno ${a.name}`}
                  onChange={(e) => setAllergens((m) => { const n = { ...m }; if (e.target.value) n[a.id] = e.target.value as Level; else delete n[a.id]; return n; })}>
                  <option value="">No contiene</option><option value="contains">Contiene</option><option value="may_contain">Puede contener</option>
                </select>
              </label>
            ))}
          </div>
        </Card>

        <Card title="Variantes y extras">
          {data.groups.length === 0 ? <p className="text-sm text-muted">No hay grupos de opciones. Créalos en Variantes y extras.</p> : (
            <div className="space-y-2">
              {data.groups.map((g) => (
                <label key={g.id} className="flex items-start gap-3 rounded-xl border border-line px-3 py-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={groups.includes(g.id)} onChange={(e) => setGroups((l) => e.target.checked ? [...l, g.id] : l.filter((x) => x !== g.id))} />
                  <span><span className="font-medium">{g.name}</span> <span className="text-muted">({g.kind === "variant" ? "variante" : "extra"})</span>
                    <span className="block text-xs text-muted">{g.options || "Sin opciones"}</span></span>
                </label>
              ))}
            </div>
          )}
        </Card>

        <Card title="Horario de venta" action={<Button type="button" size="sm" variant="secondary" onClick={() => setWindows((w) => [...w, { weekday: 1, start: "08:00", end: "12:00" }])}>Agregar horario</Button>}>
          <p className="mb-3 text-sm text-muted">Sin horarios, el producto se vende durante todo el horario de atención.</p>
          {Object.keys(fields).some((k) => k.startsWith("windows")) && <p className="mb-2 text-sm text-danger">La hora de inicio debe ser anterior a la de fin.</p>}
          <ul className="space-y-2">
            {windows.map((w, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
                <select aria-label="Día" value={w.weekday} className="h-9 rounded-lg border border-line bg-warm-white px-2"
                  onChange={(e) => setWindows((l) => l.map((x, j) => (j === i ? { ...x, weekday: Number(e.target.value) } : x)))}>
                  {DAYS.map((d, n) => <option key={n} value={n}>{d}</option>)}
                </select>
                <input aria-label="Desde" type="time" value={w.start} className="h-9 rounded-lg border border-line bg-warm-white px-2" onChange={(e) => setWindows((l) => l.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                <span>a</span>
                <input aria-label="Hasta" type="time" value={w.end} className="h-9 rounded-lg border border-line bg-warm-white px-2" onChange={(e) => setWindows((l) => l.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                <Button type="button" size="sm" variant="ghost" onClick={() => setWindows((l) => l.filter((_, j) => j !== i))}>Quitar</Button>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="space-y-6">
        <Card title="Venta">
          <div className="space-y-4">
            <label className="block text-sm">Precio (Q) *<input name="price" inputMode="decimal" required defaultValue={p ? (p.price_cents / 100).toFixed(2) : ""} placeholder="0.00" aria-invalid={inv("priceCents")} className={input} /></label>
            <label className="block text-sm">Categoría *<select name="category" required defaultValue={p?.category_id ?? data.categories[0]?.id} className={input}>
              {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="block text-sm">Estación de preparación<select name="station" defaultValue={p?.station_id ?? ""} className={input}>
              <option value="">Sin estación</option>{data.stations.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="block text-sm">Estado<select name="status" defaultValue={p?.status ?? "active"} className={input}>
              <option value="active">Activo</option><option value="inactive">Inactivo (oculto)</option><option value="archived">Archivado</option></select></label>
            <div className="flex gap-3">
              <label className="block flex-1 text-sm">SKU<input name="sku" maxLength={40} defaultValue={p?.sku ?? ""} className={input} /></label>
              <label className="block w-24 text-sm">Orden<input name="sort" type="number" min={0} max={9999} defaultValue={p?.sort_order ?? 0} className={input} /></label>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="featured" defaultChecked={p?.featured} />Destacado en el menú</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="soldOut" defaultChecked={p?.sold_out} />Agotado por hoy</label>
          </div>
        </Card>
        <Card title="Inventario">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={track} onChange={(e) => setTrack(e.target.checked)} />Controlar existencias</label>
          {track && <div className="mt-3 flex gap-3">
            <label className="block flex-1 text-sm">Existencia<input name="stockQty" type="number" min={0} step="any" defaultValue={p?.stock_qty ?? ""} className={input} /></label>
            <label className="block flex-1 text-sm">Mínimo<input name="stockMin" type="number" min={0} step="any" defaultValue={p?.stock_min ?? ""} className={input} /></label>
          </div>}
        </Card>
        <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>
        <div className="flex gap-2">
          <Button type="submit" loading={pending}>{p ? "Guardar cambios" : "Crear producto"}</Button>
          <Button type="button" variant="ghost" onClick={() => router.push("/admin/menu")}>Volver</Button>
        </div>
        {p && <p className="text-xs text-muted">Los cambios de precio y disponibilidad quedan en la auditoría.</p>}
      </div>
    </form>
  );
}

"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, Empty } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { saveCoupon, savePromotion } from "@/features/admin/promotions-actions";
import type { PromoRow } from "@/features/admin/promotions";
import { fmtDate, localDay, localToIso } from "@/lib/dates";

const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3";
const STATUS: Record<string, [string, "success" | "neutral" | "warning" | "info"]> = { draft: ["Borrador", "warning"], active: ["Activa", "success"], paused: ["Pausada", "info"], ended: ["Terminada", "neutral"] };
const day = (v: FormDataEntryValue | null, end = false) => { const s = String(v ?? ""); return s ? localToIso(s, end ? "23:59" : "00:00") : null; };
const dayOf = (iso: string | null) => (iso ? localDay(new Date(iso)) : "");
const num = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim(); return s ? Number(s) : null; };

export function PromotionsManager({ promos, categories, products }: { promos: PromoRow[]; categories: { id: string; name: string }[]; products: { id: string; name: string }[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [applies, setApplies] = useState<"order" | "category" | "product">("order");
  const run = (fn: () => Promise<{ ok: boolean; error?: string; fields?: Record<string, string> }>, ok: string) => start(async () => {
    const r = await fn(); setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: staffError(r.fields ? Object.values(r.fields)[0] : r.error) }); if (r.ok) setEdit(null);
  });
  const open = (key: string, a: "order" | "category" | "product" = "order") => { setApplies(a); setEdit(key); };

  const promoForm = (p: PromoRow | null) => (
    <form className="grid gap-3 sm:grid-cols-4" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? "");
      run(() => savePromotion({ id: p?.id ?? null, name: s("name"), kind: s("kind") as "percent", value: Number(s("value")), appliesTo: applies,
        categoryIds: f.getAll("cats").map(String), productIds: f.getAll("prods").map(String), startsAt: day(f.get("from")), endsAt: day(f.get("to"), true),
        maxUses: num(f.get("max")), stackable: f.get("stack") === "on", conditions: s("conditions"), status: s("status") as "draft" }), "Promoción guardada.");
    }}>
      <label className="text-sm sm:col-span-2">Nombre interno<input name="name" required maxLength={120} defaultValue={p?.name} className={input} /></label>
      <label className="text-sm">Tipo<select name="kind" defaultValue={p?.kind ?? "percent"} className={input}><option value="percent">Porcentaje (%)</option><option value="fixed">Monto fijo (Q)</option></select></label>
      <label className="text-sm">Valor<input name="value" type="number" min={0.01} step="0.01" required defaultValue={p?.value} className={input} /></label>
      <label className="text-sm">Aplica a<select value={applies} onChange={(e) => setApplies(e.target.value as "order")} className={input}><option value="order">Toda la cuenta</option><option value="category">Categorías</option><option value="product">Productos</option></select></label>
      <label className="text-sm">Desde<input name="from" type="date" defaultValue={dayOf(p?.starts_at ?? null)} className={input} /></label>
      <label className="text-sm">Hasta<input name="to" type="date" defaultValue={dayOf(p?.ends_at ?? null)} className={input} /></label>
      <label className="text-sm">Usos máximos<input name="max" type="number" min={1} defaultValue={p?.max_uses ?? ""} placeholder="Sin límite" className={input} /></label>
      {applies === "category" && <fieldset className="text-sm sm:col-span-4"><legend>Categorías</legend><div className="mt-1 flex flex-wrap gap-3">{categories.map((c) => <label key={c.id} className="flex items-center gap-1.5"><input type="checkbox" name="cats" value={c.id} defaultChecked={p?.category_ids.includes(c.id)} />{c.name}</label>)}</div></fieldset>}
      {applies === "product" && <fieldset className="text-sm sm:col-span-4"><legend>Productos</legend><div className="mt-1 grid max-h-48 grid-cols-2 gap-1 overflow-y-auto sm:grid-cols-4">{products.map((c) => <label key={c.id} className="flex items-center gap-1.5"><input type="checkbox" name="prods" value={c.id} defaultChecked={p?.product_ids.includes(c.id)} />{c.name}</label>)}</div></fieldset>}
      <label className="text-sm sm:col-span-3">Condiciones visibles para el personal<input name="conditions" maxLength={600} defaultValue={p?.conditions ?? ""} className={input} /></label>
      <label className="text-sm">Estado<select name="status" defaultValue={p?.status ?? "draft"} className={input}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
      <label className="flex items-center gap-2 text-sm sm:col-span-4"><input type="checkbox" name="stack" defaultChecked={p?.stackable} />Se puede combinar con otras promociones</label>
      <div className="flex gap-2 sm:col-span-4"><Button type="submit" size="sm" loading={pending}>Guardar</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
    </form>
  );

  const couponForm = (promotionId: string, c: PromoRow["coupons"][number] | null) => (
    <form className="grid gap-3 rounded-xl bg-warm-white p-3 sm:grid-cols-6" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      run(() => saveCoupon({ id: c?.id ?? null, promotionId, code: String(f.get("code")), maxRedemptions: num(f.get("max")), perCustomer: num(f.get("per")),
        validFrom: day(f.get("from")), validUntil: day(f.get("to"), true), active: f.get("active") === "on" }), "Cupón guardado.");
    }}>
      <label className="text-sm">Código<input name="code" required maxLength={30} defaultValue={c?.code} placeholder="NIDO10" className={`${input} uppercase`} /></label>
      <label className="text-sm">Canjes máx.<input name="max" type="number" min={1} defaultValue={c?.max_redemptions ?? ""} className={input} /></label>
      <label className="text-sm">Por cliente<input name="per" type="number" min={1} max={100} defaultValue={c?.per_customer_limit ?? ""} className={input} /></label>
      <label className="text-sm">Desde<input name="from" type="date" defaultValue={dayOf(c?.valid_from ?? null)} className={input} /></label>
      <label className="text-sm">Hasta<input name="to" type="date" defaultValue={dayOf(c?.valid_until ?? null)} className={input} /></label>
      <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="active" defaultChecked={c?.active ?? true} />Activo</label>
      <div className="flex gap-2 sm:col-span-6"><Button type="submit" size="sm" loading={pending}>Guardar cupón</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
    </form>
  );

  return (
    <div className="space-y-4">
      <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>
      {edit === "new" ? <Card title="Nueva promoción">{promoForm(null)}</Card> : <Button variant="secondary" onClick={() => open("new")}>Nueva promoción</Button>}
      {promos.length === 0 && <Empty>No hay promociones.</Empty>}
      {promos.map((p) => (
        <Card key={p.id}>
          {edit === p.id ? promoForm(p) : (
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex flex-wrap items-center gap-2 font-display text-xl">{p.name}<Badge tone={STATUS[p.status][1]}>{STATUS[p.status][0]}</Badge>{p.is_demo && <Badge tone="warning">Demo</Badge>}</h3>
                <p className="text-sm text-muted">{p.kind === "percent" ? `${p.value}% de descuento` : `Q${p.value.toFixed(2)} de descuento`} · {p.applies_to === "order" ? "toda la cuenta" : p.applies_to === "category" ? `${p.category_ids.length} categorías` : `${p.product_ids.length} productos`}
                  {p.starts_at || p.ends_at ? ` · ${p.starts_at ? fmtDate(p.starts_at, "es", { dateStyle: "medium" }) : "…"} – ${p.ends_at ? fmtDate(p.ends_at, "es", { dateStyle: "medium" }) : "…"}` : ""}
                  {` · ${p.uses}${p.max_uses ? ` / ${p.max_uses}` : ""} usos`}</p>
                {p.conditions && <p className="text-xs text-muted">{p.conditions}</p>}
              </div>
              <Button size="sm" variant="ghost" onClick={() => open(p.id, p.applies_to)}>Editar</Button>
            </div>
          )}
          <div className="mt-3 space-y-2">
            {p.coupons.map((c) => edit === `c:${c.id}` ? <div key={c.id}>{couponForm(p.id, c)}</div> : (
              <div key={c.id} className="flex flex-wrap items-center gap-3 text-sm">
                <code className="rounded-lg bg-surface-muted px-2 py-0.5">{c.code}</code>
                <span className="flex-1 text-muted">{c.redemptions}{c.max_redemptions ? ` / ${c.max_redemptions}` : ""} canjes{c.valid_until ? ` · hasta ${fmtDate(c.valid_until, "es", { dateStyle: "medium" })}` : ""}</span>
                {!c.active && <Badge>Inactivo</Badge>}
                <Button size="sm" variant="ghost" onClick={() => setEdit(`c:${c.id}`)}>Editar</Button>
              </div>
            ))}
            {edit === `c:new:${p.id}` ? couponForm(p.id, null) : <Button size="sm" variant="ghost" onClick={() => setEdit(`c:new:${p.id}`)}>+ Cupón</Button>}
          </div>
        </Card>
      ))}
    </div>
  );
}

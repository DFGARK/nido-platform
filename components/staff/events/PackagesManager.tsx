"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { saveExtra, savePackage } from "@/features/admin/events-actions";
import type { ExtraRow, PackageRow } from "@/features/admin/events";
import { formatQ, parseQ } from "@/lib/currency";

const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3";
const area = "mt-1 block w-full rounded-xl border border-line bg-warm-white px-3 py-2";
const STATUS: Record<string, [string, "success" | "neutral" | "warning"]> = { draft: ["Borrador", "warning"], published: ["Publicado", "success"], archived: ["Archivado", "neutral"] };
const PRICING: Record<string, string> = { flat: "Precio fijo", per_child: "Por niño", per_guest: "Por invitado" };
const money = (c: number | null) => (c === null ? "" : (c / 100).toFixed(2));

export function PackagesManager({ packages, extras, resources }: { packages: PackageRow[]; extras: ExtraRow[]; resources: { key: string; name: string }[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string; fields?: Record<string, string> }>, ok: string) => start(async () => {
    const r = await fn(); setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: staffError(r.fields ? Object.values(r.fields)[0] : r.error) }); if (r.ok) setEdit(null);
  });
  const optQ = (v: FormDataEntryValue | null): number | null | undefined => { const s = String(v ?? "").trim(); if (!s) return null; const c = parseQ(s); return c === null ? undefined : c; };
  const optInt = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim(); return s ? Number(s) : null; };

  const pkgForm = (p: PackageRow | null) => (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? "");
      const money = ["base", "xc", "xa"].map((k) => optQ(f.get(k)));
      if (money.some((m) => m === undefined)) { setMsg({ ok: false, text: "Revisa los montos." }); return; }
      const includes = s("includes").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [es, en = ""] = l.split("|").map((x) => x.trim()); return { es, en }; });
      const dep = optInt(f.get("deposit"));
      run(() => savePackage({ id: p?.id ?? null, nameEs: s("nameEs"), nameEn: s("nameEn"), descEs: s("descEs"), descEn: s("descEn"), slug: s("slug"),
        basePriceCents: money[0] ?? null, depositBps: dep === null ? null : Math.round(dep * 100), durationMinutes: Number(s("duration")),
        childrenIncluded: optInt(f.get("ci")), adultsIncluded: optInt(f.get("ai")), extraChildCents: money[1] ?? null, extraAdultCents: money[2] ?? null,
        includes, restrictionsEs: s("rEs"), restrictionsEn: s("rEn"), blocks: f.getAll("blocks").map(String), sortOrder: Number(s("sort")) || 0, status: s("status") as "draft" }), "Paquete guardado.");
    }}>
      <label className="text-sm">Nombre (español) *<input name="nameEs" required maxLength={120} defaultValue={p?.name_es} className={input} /></label>
      <label className="text-sm">Nombre (inglés)<input name="nameEn" maxLength={120} defaultValue={p?.name_en} className={input} /></label>
      <label className="text-sm">Descripción (español)<textarea name="descEs" rows={2} maxLength={800} defaultValue={p?.desc_es} className={area} /></label>
      <label className="text-sm">Descripción (inglés)<textarea name="descEn" rows={2} maxLength={800} defaultValue={p?.desc_en} className={area} /></label>
      <div className="grid grid-cols-3 gap-3 sm:col-span-2">
        <label className="text-sm">Precio base (Q)<input name="base" inputMode="decimal" defaultValue={money(p?.base_price_cents ?? null)} placeholder="Cotizar" className={input} /></label>
        <label className="text-sm">Anticipo (%)<input name="deposit" type="number" min={0} max={100} step="any" defaultValue={p?.deposit_bps != null ? p.deposit_bps / 100 : ""} className={input} /></label>
        <label className="text-sm">Duración (min)<input name="duration" type="number" min={30} max={720} step={15} defaultValue={p?.duration_minutes ?? 180} className={input} /></label>
        <label className="text-sm">Niños incluidos<input name="ci" type="number" min={0} max={500} defaultValue={p?.children_included ?? ""} className={input} /></label>
        <label className="text-sm">Adultos incluidos<input name="ai" type="number" min={0} max={500} defaultValue={p?.adults_included ?? ""} className={input} /></label>
        <span />
        <label className="text-sm">Niño adicional (Q)<input name="xc" inputMode="decimal" defaultValue={money(p?.extra_child_cents ?? null)} className={input} /></label>
        <label className="text-sm">Adulto adicional (Q)<input name="xa" inputMode="decimal" defaultValue={money(p?.extra_adult_cents ?? null)} className={input} /></label>
      </div>
      <label className="text-sm sm:col-span-2">Incluye (una línea por elemento; inglés opcional tras “|”)
        <textarea name="includes" rows={4} defaultValue={p?.includes.map((x) => (x.en ? `${x.es} | ${x.en}` : x.es)).join("\n")} placeholder="Decoración temática | Themed decoration" className={area} /></label>
      <label className="text-sm">Restricciones (español)<textarea name="rEs" rows={2} maxLength={600} defaultValue={p?.restrictions_es} className={area} /></label>
      <label className="text-sm">Restricciones (inglés)<textarea name="rEn" rows={2} maxLength={600} defaultValue={p?.restrictions_en} className={area} /></label>
      <fieldset className="text-sm sm:col-span-2"><legend>Espacios que bloquea al confirmarse (vacío = salón de fiestas)</legend>
        <div className="mt-1 flex flex-wrap gap-4">{resources.map((r) => <label key={r.key} className="flex items-center gap-2"><input type="checkbox" name="blocks" value={r.key} defaultChecked={p?.blocks_resource_keys.includes(r.key)} />{r.name}</label>)}</div>
      </fieldset>
      <label className="text-sm">Estado<select name="status" defaultValue={p?.status ?? "draft"} className={input}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">Orden<input name="sort" type="number" min={0} max={9999} defaultValue={p?.sort_order ?? packages.length + 1} className={input} /></label>
        <label className="text-sm">Identificador URL<input name="slug" maxLength={60} defaultValue={p?.slug} placeholder="automático" className={input} /></label>
      </div>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" size="sm" loading={pending}>Guardar paquete</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
    </form>
  );

  const extraForm = (x: ExtraRow | null) => (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? ""); const price = optQ(f.get("price"));
      if (price === undefined) { setMsg({ ok: false, text: "Revisa el precio." }); return; }
      run(() => saveExtra({ id: x?.id ?? null, nameEs: s("nameEs"), nameEn: s("nameEn"), descEs: s("descEs"), descEn: s("descEn"), priceCents: price,
        pricing: s("pricing") as "flat", active: f.get("active") === "on", sortOrder: Number(s("sort")) || 0 }), "Extra guardado.");
    }}>
      <label className="text-sm">Nombre (español) *<input name="nameEs" required maxLength={120} defaultValue={x?.name_es} className={input} /></label>
      <label className="text-sm">Nombre (inglés)<input name="nameEn" maxLength={120} defaultValue={x?.name_en} className={input} /></label>
      <label className="text-sm">Descripción (español)<input name="descEs" maxLength={400} defaultValue={x?.desc_es} className={input} /></label>
      <label className="text-sm">Descripción (inglés)<input name="descEn" maxLength={400} defaultValue={x?.desc_en} className={input} /></label>
      <label className="text-sm">Precio (Q)<input name="price" inputMode="decimal" defaultValue={money(x?.price_cents ?? null)} placeholder="Cotizar" className={input} /></label>
      <label className="text-sm">Cálculo<select name="pricing" defaultValue={x?.pricing ?? "flat"} className={input}>{Object.entries(PRICING).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="text-sm">Orden<input name="sort" type="number" min={0} max={9999} defaultValue={x?.sort_order ?? extras.length + 1} className={input} /></label>
      <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="active" defaultChecked={x?.active ?? true} />Activo</label>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" size="sm" loading={pending}>Guardar extra</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
    </form>
  );

  return (
    <div className="space-y-8">
      <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>
      <section className="space-y-4">
        <div className="flex items-center justify-between"><h2 className="font-display text-2xl">Paquetes</h2>{edit !== "p:new" && <Button size="sm" variant="secondary" onClick={() => setEdit("p:new")}>Nuevo paquete</Button>}</div>
        {edit === "p:new" && <Card>{pkgForm(null)}</Card>}
        {packages.map((p) => (
          <Card key={p.id}>
            {edit === `p:${p.id}` ? pkgForm(p) : (
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <h3 className="flex flex-wrap items-center gap-2 font-display text-xl">{p.name_es}<Badge tone={STATUS[p.status][1]}>{STATUS[p.status][0]}</Badge>{p.is_demo && <Badge tone="warning">Precio de demostración</Badge>}</h3>
                  <p className="text-sm text-muted">{p.base_price_cents === null ? "Solicitar cotización" : formatQ(p.base_price_cents)} · {p.duration_minutes / 60} h
                    {p.children_included != null && ` · ${p.children_included} niños incluidos`}{p.deposit_bps != null && ` · anticipo ${p.deposit_bps / 100}%`}</p>
                  {p.includes.length > 0 && <p className="mt-1 text-xs text-muted">Incluye: {p.includes.map((x) => x.es).join(", ")}</p>}
                </div>
                <Button size="sm" variant="ghost" onClick={() => setEdit(`p:${p.id}`)}>Editar</Button>
              </div>
            )}
          </Card>
        ))}
      </section>
      <section className="space-y-4">
        <div className="flex items-center justify-between"><h2 className="font-display text-2xl">Extras</h2>{edit !== "x:new" && <Button size="sm" variant="secondary" onClick={() => setEdit("x:new")}>Nuevo extra</Button>}</div>
        {edit === "x:new" && <Card>{extraForm(null)}</Card>}
        <Card>
          <ul className="divide-y divide-line">
            {extras.map((x) => (
              <li key={x.id} className="py-3">
                {edit === `x:${x.id}` ? extraForm(x) : (
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className={`flex-1 ${x.active ? "" : "text-muted line-through"}`}>{x.name_es}{x.desc_es && <span className="block text-xs text-muted">{x.desc_es}</span>}</span>
                    {x.is_demo && <Badge tone="warning">Demo</Badge>}
                    <span className="tabular-nums">{x.price_cents === null ? "Cotizar" : formatQ(x.price_cents)}</span>
                    <span className="w-24 text-xs text-muted">{PRICING[x.pricing]}</span>
                    <Button size="sm" variant="ghost" onClick={() => setEdit(`x:${x.id}`)} aria-label={`Editar ${x.name_es}`}>Editar</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </div>
  );
}

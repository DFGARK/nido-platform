"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, Empty } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { deleteFaq, publishSection, restoreRevision, saveBanner, saveFaq, saveSectionDraft, saveTestimonial, setMessageStatus, updateGalleryItem } from "@/features/admin/content-actions";
import type { BannerRow, FaqRow, GalleryRow, I18n, MessageRow, SectionRow, TestimonialRow } from "@/features/admin/content";
import { fmtDateTime, localDay, localToIso } from "@/lib/dates";

const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3";
const area = "mt-1 block w-full rounded-xl border border-line bg-warm-white px-3 py-2";
type Res = { ok: boolean; error?: string; fields?: Record<string, string> };

function useRunner() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const run = (fn: () => Promise<Res>, ok: string, after?: () => void) => start(async () => {
    const r = await fn(); setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: staffError(r.fields ? Object.values(r.fields)[0] : r.error) }); if (r.ok) { setEdit(null); after?.(); }
  });
  const status = <p role="status" aria-live="polite" className={msg ? `mb-4 rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>;
  return { pending, run, status, edit, setEdit };
}
const Bi = ({ name, label, v, max, rows }: { name: string; label: string; v?: I18n; max: number; rows?: number }) => (
  <div className="grid gap-3 sm:grid-cols-2">
    <label className="text-sm">{label} (español){rows ? <textarea name={`${name}.es`} rows={rows} maxLength={max} defaultValue={v?.es} className={area} /> : <input name={`${name}.es`} maxLength={max} defaultValue={v?.es} className={input} />}</label>
    <label className="text-sm">{label} (inglés){rows ? <textarea name={`${name}.en`} rows={rows} maxLength={max} defaultValue={v?.en} className={area} /> : <input name={`${name}.en`} maxLength={max} defaultValue={v?.en} className={input} />}</label>
  </div>
);
const bi = (f: FormData, n: string) => ({ es: String(f.get(`${n}.es`) ?? ""), en: String(f.get(`${n}.en`) ?? "") });
const FIELD: Record<string, string> = { title: "Título", subtitle: "Subtítulo", body: "Texto", cta: "Botón", note: "Nota" };
const PAGE: Record<string, string> = { home: "Inicio", about: "Nosotros", playroom: "Playroom", birthdays: "Cumpleaños", menu: "Menú", contact: "Contacto" };

export function SectionsEditor({ sections }: { sections: SectionRow[] }) {
  const { pending, run, status, edit, setEdit } = useRunner();
  const [extra, setExtra] = useState<string[]>([]);
  if (!sections.length) return <Empty>No hay secciones editables.</Empty>;
  return (
    <div className="space-y-4">
      {status}
      {sections.map((s) => {
        const keys = Array.from(new Set([...Object.keys(s.draft), ...(edit === s.id ? extra : [])]));
        return (
          <Card key={s.id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex flex-wrap items-center gap-2 font-display text-xl">{PAGE[s.page] ?? s.page} · {s.key}
                {s.published ? <Badge tone="success">Publicado</Badge> : <Badge tone="warning">Sin publicar</Badge>}
                {s.published && s.dirty && <Badge tone="honey">Borrador con cambios</Badge>}{!s.visible && <Badge>Oculto</Badge>}</h2>
              <div className="flex gap-2">
                {edit !== s.id && <Button size="sm" variant="ghost" onClick={() => { setExtra([]); setEdit(s.id); }}>Editar borrador</Button>}
                {(s.dirty || !s.published) && <Button size="sm" disabled={pending} onClick={() => run(() => publishSection({ id: s.id, publish: true }), "Publicado en el sitio.")}>Publicar</Button>}
                {s.published && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => publishSection({ id: s.id, publish: false }), "Sección retirada del sitio.")}>Despublicar</Button>}
              </div>
            </div>
            {edit === s.id ? (
              <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
                run(() => saveSectionDraft({ id: s.id, fields: Object.fromEntries(keys.map((k) => [k, bi(f, k)])), visible: f.get("visible") === "on" }), "Borrador guardado. Publícalo para que se vea en el sitio."); }}>
                {keys.map((k) => <Bi key={k} name={k} label={FIELD[k] ?? k} v={s.draft[k]} max={4000} rows={k === "body" ? 5 : undefined} />)}
                <div className="flex flex-wrap gap-2">{Object.keys(FIELD).filter((k) => !keys.includes(k)).map((k) => <Button key={k} type="button" size="sm" variant="ghost" onClick={() => setExtra((x) => [...x, k])}>+ {FIELD[k]}</Button>)}</div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="visible" defaultChecked={s.visible} />Visible</label>
                <div className="flex gap-2"><Button type="submit" size="sm" loading={pending}>Guardar borrador</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
              </form>
            ) : (
              <div className="mt-3 space-y-1 text-sm">{Object.entries(s.draft).map(([k, v]) => <p key={k}><span className="text-muted">{FIELD[k] ?? k}:</span> {v.es}</p>)}</div>
            )}
            {s.revisions.length > 0 && (
              <details className="mt-3 text-sm"><summary className="cursor-pointer text-muted">Historial ({s.revisions.length})</summary>
                <ul className="mt-2 space-y-1">{s.revisions.map((r) => <li key={r.id} className="flex items-center gap-2">
                  <span className="flex-1">{({ publish: "Publicado", unpublish: "Despublicado", restore: "Restaurado" } as Record<string, string>)[r.action]} · {fmtDateTime(r.created_at, "es")}{r.actor ? ` · ${r.actor}` : ""}</span>
                  {r.action !== "unpublish" && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => restoreRevision({ id: r.id }), "Versión restaurada al borrador.")}>Restaurar</Button>}</li>)}</ul>
              </details>
            )}
          </Card>
        );
      })}
    </div>
  );
}

const FAQ_CAT: Record<string, string> = { playroom: "Playroom", reservations: "Reservaciones", cafe: "Cafetería", birthdays: "Cumpleaños", safety: "Seguridad", payments: "Pagos", cancellations: "Cancelaciones" };
export function FaqsManager({ faqs }: { faqs: FaqRow[] }) {
  const { pending, run, status, edit, setEdit } = useRunner();
  const form = (q: FaqRow | null) => (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
      run(() => saveFaq({ id: q?.id ?? null, category: f.get("cat") as "cafe", question: bi(f, "q"), answer: bi(f, "a"), status: f.get("status") as "draft", sortOrder: Number(f.get("sort")) || 0 }), "Pregunta guardada."); }}>
      <Bi name="q" label="Pregunta" v={q?.question} max={300} />
      <Bi name="a" label="Respuesta" v={q?.answer} max={2000} rows={3} />
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm">Categoría<select name="cat" defaultValue={q?.category ?? "playroom"} className={input}>{Object.entries(FAQ_CAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="text-sm">Estado<select name="status" defaultValue={q?.status ?? "draft"} className={input}><option value="draft">Borrador</option><option value="published">Publicada</option></select></label>
        <label className="text-sm">Orden<input name="sort" type="number" min={0} max={9999} defaultValue={q?.sort_order ?? faqs.length + 1} className={input} /></label>
      </div>
      <div className="flex gap-2"><Button type="submit" size="sm" loading={pending}>Guardar</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button>
        {q && <Button type="button" size="sm" variant="ghost" className="text-danger" onClick={() => { if (confirm("¿Eliminar esta pregunta?")) run(() => deleteFaq({ id: q.id }), "Pregunta eliminada."); }}>Eliminar</Button>}</div>
    </form>
  );
  return (
    <div className="space-y-3">
      {status}
      {edit === "new" ? <Card>{form(null)}</Card> : <Button variant="secondary" onClick={() => setEdit("new")}>Nueva pregunta</Button>}
      {faqs.map((q) => <Card key={q.id}>{edit === q.id ? form(q) : (
        <div className="flex flex-wrap items-start gap-3"><div className="flex-1"><p className="font-medium">{q.question.es}</p><p className="text-sm text-muted">{q.answer.es}</p></div>
          <Badge>{FAQ_CAT[q.category]}</Badge>{q.status === "published" ? <Badge tone="success">Publicada</Badge> : <Badge tone="warning">Borrador</Badge>}{q.is_demo && <Badge tone="warning">Demo</Badge>}
          <Button size="sm" variant="ghost" onClick={() => setEdit(q.id)}>Editar</Button></div>)}</Card>)}
    </div>
  );
}

export function TestimonialsManager({ rows }: { rows: TestimonialRow[] }) {
  const { pending, run, status, edit, setEdit } = useRunner();
  const form = (t: TestimonialRow | null) => (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
      run(() => saveTestimonial({ id: t?.id ?? null, author: String(f.get("author")), body: bi(f, "b"), source: String(f.get("source") ?? ""), consent: f.get("consent") === "on",
        status: f.get("status") as "pending", sortOrder: Number(f.get("sort")) || 0 }), "Testimonio guardado."); }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">Nombre visible<input name="author" required maxLength={60} defaultValue={t?.author_display} placeholder="Ana G." className={input} /></label>
        <label className="text-sm">Fuente<input name="source" maxLength={60} defaultValue={t?.source ?? ""} placeholder="Google, en persona…" className={input} /></label>
        <label className="text-sm">Estado<select name="status" defaultValue={t?.status ?? "pending"} className={input}><option value="pending">Pendiente</option><option value="published">Publicado</option><option value="hidden">Oculto</option></select></label>
      </div>
      <Bi name="b" label="Testimonio" v={t?.body} max={1000} rows={3} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="consent" defaultChecked={t?.consent_confirmed} />Es un testimonio real y la persona autorizó publicarlo</label>
      <input type="hidden" name="sort" value={t?.sort_order ?? rows.length + 1} />
      <div className="flex gap-2"><Button type="submit" size="sm" loading={pending}>Guardar</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
    </form>
  );
  return (
    <div className="space-y-3">
      {status}
      <p className="text-sm text-muted">El sitio no muestra testimonios inventados. Solo se publican los que tienen autorización confirmada.</p>
      {edit === "new" ? <Card>{form(null)}</Card> : <Button variant="secondary" onClick={() => setEdit("new")}>Nuevo testimonio</Button>}
      {rows.length === 0 && edit !== "new" && <Empty>Sin testimonios.</Empty>}
      {rows.map((t) => <Card key={t.id}>{edit === t.id ? form(t) : (
        <div className="flex flex-wrap items-start gap-3"><div className="flex-1"><p>“{t.body.es}”</p><p className="text-sm text-muted">{t.author_display}{t.source ? ` · ${t.source}` : ""}</p></div>
          <Badge tone={t.status === "published" ? "success" : t.status === "hidden" ? "neutral" : "warning"}>{({ pending: "Pendiente", published: "Publicado", hidden: "Oculto" } as Record<string, string>)[t.status]}</Badge>
          <Button size="sm" variant="ghost" onClick={() => setEdit(t.id)}>Editar</Button></div>)}</Card>)}
    </div>
  );
}

export function GalleryManager({ rows }: { rows: GalleryRow[] }) {
  const { pending, run, status } = useRunner();
  return (
    <div className="space-y-3">
      {status}
      <p className="rounded-xl border border-line bg-surface p-3 text-sm text-muted">La subida de fotos se activa al conectar el almacenamiento de Supabase. No publiques fotos donde se identifique a menores sin autorización escrita de sus padres.</p>
      {rows.length === 0 ? <Empty>La galería está vacía. El sitio muestra ilustraciones neutrales mientras tanto.</Empty> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((g) => (
            <Card key={g.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {g.url && <img src={g.url} alt={g.caption.es ?? ""} className="mb-3 aspect-[4/3] w-full rounded-xl object-cover" />}
              <form className="space-y-2 text-sm" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
                run(() => updateGalleryItem({ id: g.id, visible: f.get("visible") === "on", minorsConsent: f.get("minors") === "on", caption: bi(f, "c") }), "Foto actualizada."); }}>
                <label className="block">Pie de foto<input name="c.es" defaultValue={g.caption.es} maxLength={200} className={input} /></label>
                <input type="hidden" name="c.en" value={g.caption.en ?? ""} />
                <label className="flex items-center gap-2"><input type="checkbox" name="visible" defaultChecked={g.visible} />Visible</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="minors" defaultChecked={g.minors_consent} />Autorización de padres (si aparecen menores)</label>
                <Button type="submit" size="sm" loading={pending}>Guardar</Button>
              </form>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function BannersManager({ rows }: { rows: BannerRow[] }) {
  const { pending, run, status, edit, setEdit } = useRunner();
  const d = (v: FormDataEntryValue | null, end = false) => { const s = String(v ?? ""); return s ? localToIso(s, end ? "23:59" : "00:00") : null; };
  const form = (b: BannerRow | null) => (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
      run(() => saveBanner({ id: b?.id ?? null, title: bi(f, "t"), body: bi(f, "b"), link: String(f.get("link") ?? ""), startsAt: d(f.get("from")), endsAt: d(f.get("to"), true), status: f.get("status") as "draft" }), "Aviso guardado."); }}>
      <Bi name="t" label="Título" v={b?.title} max={120} />
      <Bi name="b" label="Texto" v={b?.body} max={300} />
      <div className="grid gap-3 sm:grid-cols-4">
        <label className="text-sm">Enlace<input name="link" maxLength={300} defaultValue={b?.link ?? ""} placeholder="/es/reservations" className={input} /></label>
        <label className="text-sm">Desde<input name="from" type="date" defaultValue={b?.starts_at ? localDay(new Date(b.starts_at)) : ""} className={input} /></label>
        <label className="text-sm">Hasta<input name="to" type="date" defaultValue={b?.ends_at ? localDay(new Date(b.ends_at)) : ""} className={input} /></label>
        <label className="text-sm">Estado<select name="status" defaultValue={b?.status ?? "draft"} className={input}><option value="draft">Borrador</option><option value="published">Publicado</option></select></label>
      </div>
      <div className="flex gap-2"><Button type="submit" size="sm" loading={pending}>Guardar</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
    </form>
  );
  return (
    <div className="space-y-3">
      {status}
      {edit === "new" ? <Card>{form(null)}</Card> : <Button variant="secondary" onClick={() => setEdit("new")}>Nuevo aviso</Button>}
      {rows.length === 0 && edit !== "new" && <Empty>Sin avisos.</Empty>}
      {rows.map((b) => <Card key={b.id}>{edit === b.id ? form(b) : (
        <div className="flex flex-wrap items-center gap-3"><div className="flex-1"><p className="font-medium">{b.title.es}</p><p className="text-sm text-muted">{b.body.es}</p></div>
          <Badge tone={b.status === "published" ? "success" : "warning"}>{b.status === "published" ? "Publicado" : "Borrador"}</Badge>{b.is_demo && <Badge tone="warning">Demo</Badge>}
          <Button size="sm" variant="ghost" onClick={() => setEdit(b.id)}>Editar</Button></div>)}</Card>)}
    </div>
  );
}

export function MessagesList({ rows }: { rows: MessageRow[] }) {
  const { pending, run, status } = useRunner();
  if (!rows.length) return <Empty>No hay mensajes del formulario de contacto.</Empty>;
  return (
    <div className="space-y-3">
      {status}
      {rows.map((m) => (
        <Card key={m.id} className={m.status === "archived" ? "opacity-70" : ""}>
          <div className="flex flex-wrap items-start gap-3">
            <div className="flex-1"><p className="font-medium">{m.name} {m.status === "new" && <Badge tone="info">Nuevo</Badge>}</p>
              <p className="text-xs text-muted">{fmtDateTime(m.created_at, "es")}{m.phone ? ` · ${m.phone}` : ""}{m.email ? ` · ${m.email}` : ""}</p>
              <p className="mt-2 whitespace-pre-line text-sm">{m.message}</p></div>
            <select aria-label="Estado del mensaje" value={m.status} disabled={pending} onChange={(e) => run(() => setMessageStatus({ id: m.id, status: e.target.value as "new" }), "Mensaje actualizado.")} className="h-9 rounded-xl border border-line bg-warm-white px-2 text-sm">
              <option value="new">Nuevo</option><option value="read">Leído</option><option value="archived">Archivado</option></select>
          </div>
        </Card>
      ))}
    </div>
  );
}

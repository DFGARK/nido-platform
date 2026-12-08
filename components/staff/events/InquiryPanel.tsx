"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { RES_LABEL } from "@/components/staff/labels";
import { useReason } from "@/components/staff/useReason";
import { addTask, eventPayment, eventTransition, toggleTask, updateInquiry } from "@/features/admin/events-actions";
import { formatQ, parseQ } from "@/lib/currency";
import { fmtDate, fmtDateTime, fmtTime, localToIso } from "@/lib/dates";
import { whatsappLink } from "@/lib/integrations/whatsapp";

type To = "in_review" | "quote_sent" | "awaiting_deposit" | "confirmed" | "in_preparation" | "done" | "cancelled";
const NEXT: Record<string, [To, string][]> = {
  received: [["in_review", "Revisar"], ["quote_sent", "Marcar cotización enviada"]],
  in_review: [["quote_sent", "Marcar cotización enviada"]],
  quote_sent: [["awaiting_deposit", "Esperar anticipo"], ["confirmed", "Confirmar"], ["in_review", "Volver a revisión"]],
  awaiting_deposit: [["confirmed", "Confirmar"]],
  confirmed: [["in_preparation", "En preparación"], ["done", "Marcar realizado"]],
  in_preparation: [["done", "Marcar realizado"]],
};
const PAY: Record<string, string> = { deposit: "Anticipo", balance: "Saldo", refund: "Reembolso", void: "Anulación" };
const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3";

type I = {
  id: string; code: string; status: string; contact_name: string; contact_phone: string; estimate_cents: number | null; quoted_total_cents: number | null;
  deposit_required_cents: number | null; paid_cents: number; internal_notes: string | null; assigned_staff_id: string | null; event_date: string; start_time: string;
  payments: { id: string; kind: string; amount_cents: number; method: string; reference: string | null; note: string | null; created_at: string; actor: string | null }[];
  tasks: { id: string; title: string; due_at: string | null; done: boolean }[];
};
type Conflicts = { reservations: { id: string; code: string; status: string; start_at: string; contact_name: string }[]; events: { id: string; code: string; status: string }[] } | null;

export function InquiryPanel({ i, conflicts, staff, methods, canPay }: { i: I; conflicts: Conflicts; staff: { id: string; name: string }[]; methods: { key: string; name: string }[]; canPay: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [ask, dialog] = useReason();
  const run = (fn: () => Promise<{ ok: boolean; error?: string; fields?: Record<string, string> }>, ok: string, after?: () => void) => start(async () => {
    const r = await fn();
    setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: staffError(r.fields ? Object.values(r.fields)[0] : r.error) });
    if (r.ok) { after?.(); router.refresh(); }
  });
  const total = i.quoted_total_cents ?? i.estimate_cents;
  const balance = total !== null ? total - i.paid_cents : null;
  const nConf = (conflicts?.reservations.length ?? 0) + (conflicts?.events.length ?? 0);
  const quoteMsg = `Hola ${i.contact_name.split(" ")[0]}, te escribimos de Nido sobre tu solicitud ${i.code} para el ${fmtDate(`${i.event_date}T12:00:00-06:00`, "es", { dateStyle: "long" })} a las ${i.start_time}.`
    + (total !== null ? ` El total cotizado es ${formatQ(total)}` + (i.deposit_required_cents ? ` y el anticipo para confirmar es ${formatQ(i.deposit_required_cents)}.` : ".") : "");
  const wa = whatsappLink(i.contact_phone, quoteMsg);

  return (
    <div className="space-y-6">
      {dialog}
      <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>

      <Card title="Acciones">
        <div className="flex flex-wrap gap-2">
          {(NEXT[i.status] ?? []).map(([to, label], n) => (
            <Button key={to} variant={n === 0 ? "primary" : "secondary"} disabled={pending || (to === "confirmed" && nConf > 0)} onClick={() => run(() => eventTransition({ id: i.id, to }), "Estado actualizado.")}>{label}</Button>
          ))}
          {!["done", "cancelled"].includes(i.status) && <Button variant="ghost" disabled={pending} onClick={async () => {
            const reason = await ask("Cancelar evento", "Se liberan los bloqueos de horario. Si hubo anticipo, registra el reembolso según la política.");
            if (reason) run(() => eventTransition({ id: i.id, to: "cancelled", reason }), "Evento cancelado.");
          }}>Cancelar evento</Button>}
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("soft")}>WhatsApp con cotización</a>}
        </div>
        {nConf > 0 && (
          <div className="mt-4 rounded-xl border border-[#ecd6a6] bg-[#f8ecd2] p-3 text-sm">
            <p className="font-medium text-warning">Conflictos de horario ({nConf})</p>
            <p className="text-xs">No se puede confirmar hasta resolverlos: reprograma o cancela las reservas, o cambia el evento.</p>
            <ul className="mt-2 space-y-1">
              {conflicts!.reservations.map((r) => <li key={r.id}><Link className="underline" href={`/admin/reservations/${r.id}`}>{r.code}</Link> · {r.contact_name} · {fmtTime(r.start_at, "es")} · {RES_LABEL[r.status]?.[0]}</li>)}
              {conflicts!.events.map((e) => <li key={e.id}><Link className="underline" href={`/admin/events/${e.id}`}>{e.code}</Link> · otro evento</li>)}
            </ul>
          </div>
        )}
      </Card>

      <Card title="Cotización y seguimiento">
        <form className="space-y-3" onSubmit={(e) => {
          e.preventDefault(); const f = new FormData(e.currentTarget); const q = (k: string) => { const v = String(f.get(k) ?? "").trim(); return v ? parseQ(v) : null; };
          const qt = q("quoted"); const dep = q("deposit");
          if ((String(f.get("quoted")).trim() && qt === null) || (String(f.get("deposit")).trim() && dep === null)) { setMsg({ ok: false, text: "Revisa los montos." }); return; }
          run(() => updateInquiry({ id: i.id, quotedTotalCents: qt, depositCents: dep, internalNotes: String(f.get("notes") ?? ""), assignedStaffId: String(f.get("staff") || "") || null }), "Guardado.");
        }}>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">Total cotizado (Q)<input name="quoted" inputMode="decimal" defaultValue={i.quoted_total_cents !== null ? (i.quoted_total_cents / 100).toFixed(2) : ""} placeholder={i.estimate_cents !== null ? (i.estimate_cents / 100).toFixed(2) : "Por definir"} className={input} /></label>
            <label className="text-sm">Anticipo requerido (Q)<input name="deposit" inputMode="decimal" defaultValue={i.deposit_required_cents !== null ? (i.deposit_required_cents / 100).toFixed(2) : ""} className={input} /></label>
          </div>
          <label className="block text-sm">Responsable<select name="staff" defaultValue={i.assigned_staff_id ?? ""} className={input}><option value="">Sin asignar</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label className="block text-sm">Notas internas<textarea name="notes" rows={3} maxLength={4000} defaultValue={i.internal_notes ?? ""} className="mt-1 block w-full rounded-xl border border-line bg-warm-white px-3 py-2" /></label>
          <Button type="submit" size="sm" loading={pending}>Guardar</Button>
        </form>
      </Card>

      <Card title="Pagos">
        <dl className="mb-3 grid grid-cols-3 gap-2 text-center text-sm">
          <div className="rounded-xl bg-surface-muted p-2"><dt className="text-xs text-muted">Total</dt><dd className="tabular-nums">{formatQ(total)}</dd></div>
          <div className="rounded-xl bg-surface-muted p-2"><dt className="text-xs text-muted">Pagado</dt><dd className="tabular-nums">{formatQ(i.paid_cents)}</dd></div>
          <div className="rounded-xl bg-surface-muted p-2"><dt className="text-xs text-muted">Saldo</dt><dd className="tabular-nums">{formatQ(balance)}</dd></div>
        </dl>
        {i.deposit_required_cents !== null && i.paid_cents < i.deposit_required_cents && <p className="mb-3"><Badge tone="warning">Anticipo pendiente: {formatQ(i.deposit_required_cents - i.paid_cents)}</Badge></p>}
        <ul className="mb-4 divide-y divide-line text-sm">
          {i.payments.map((p) => <li key={p.id} className="flex justify-between gap-2 py-2"><span>{PAY[p.kind]} · {methods.find((m) => m.key === p.method)?.name ?? p.method}{p.reference ? ` · ${p.reference}` : ""}
            <span className="block text-xs text-muted">{fmtDateTime(p.created_at, "es")}{p.actor ? ` · ${p.actor}` : ""}{p.note ? ` · ${p.note}` : ""}</span></span>
            <span className={`tabular-nums ${p.amount_cents < 0 ? "text-danger" : ""}`}>{formatQ(p.amount_cents)}</span></li>)}
          {i.payments.length === 0 && <li className="py-2 text-muted">Sin pagos registrados.</li>}
        </ul>
        {canPay ? (
          <form className="grid grid-cols-2 gap-3" onSubmit={(e) => {
            e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); const amt = parseQ(String(f.get("amount") ?? ""));
            if (!amt) { setMsg({ ok: false, text: "Escribe un monto válido." }); return; }
            run(() => eventPayment({ id: i.id, kind: f.get("kind") as "deposit", amountCents: amt, method: String(f.get("method")), reference: String(f.get("ref") ?? ""), note: String(f.get("note") ?? "") }),
              "Pago registrado.", () => form.reset());
          }}>
            <label className="text-sm">Tipo<select name="kind" className={input}><option value="deposit">Anticipo</option><option value="balance">Saldo</option><option value="refund">Reembolso</option></select></label>
            <label className="text-sm">Monto (Q)<input name="amount" inputMode="decimal" required className={input} /></label>
            <label className="text-sm">Método<select name="method" className={input}>{methods.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}</select></label>
            <label className="text-sm">Referencia<input name="ref" maxLength={80} className={input} /></label>
            <label className="col-span-2 text-sm">Nota (obligatoria en reembolsos)<input name="note" maxLength={300} className={input} /></label>
            <div className="col-span-2"><Button type="submit" size="sm" loading={pending}>Registrar pago</Button></div>
          </form>
        ) : <p className="text-sm text-muted">Necesitas permiso de caja para registrar pagos.</p>}
      </Card>

      <Card title="Tareas">
        <ul className="mb-3 space-y-2 text-sm">
          {i.tasks.map((t) => (
            <li key={t.id}><label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={t.done} disabled={pending} onChange={(e) => run(() => toggleTask({ inquiryId: i.id, taskId: t.id, done: e.target.checked }), "Tarea actualizada.")} />
              <span className={t.done ? "text-muted line-through" : ""}>{t.title}{t.due_at && <span className="block text-xs text-muted">Para {fmtDateTime(t.due_at, "es")}</span>}</span>
            </label></li>
          ))}
          {i.tasks.length === 0 && <li className="text-muted">Sin tareas.</li>}
        </ul>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
          e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); const d = String(f.get("due") ?? "");
          run(() => addTask({ id: i.id, title: String(f.get("title")), due: d ? localToIso(d, "09:00") : null }), "Tarea agregada.", () => form.reset());
        }}>
          <label className="flex-1 text-sm">Nueva tarea<input name="title" required minLength={2} maxLength={200} placeholder="Confirmar pastel" className={input} /></label>
          <label className="text-sm">Fecha<input name="due" type="date" className={input} /></label>
          <Button type="submit" size="sm" variant="secondary" loading={pending}>Agregar</Button>
        </form>
      </Card>
    </div>
  );
}

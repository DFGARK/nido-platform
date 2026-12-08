"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { updateCustomer } from "@/features/admin/customers-actions";

const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3 disabled:opacity-70";
type C = { id: string; full_name: string; phone: string | null; email: string | null; admin_notes: string | null; marketing_consent: boolean };

export function CustomerForm({ c, manage }: { c: C; manage: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <Card title="Datos">
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? "");
        start(async () => {
          const r = await updateCustomer({ id: c.id, fullName: s("name"), phone: s("phone"), email: s("email"), adminNotes: s("notes"), marketingConsent: f.get("mkt") === "on" });
          setMsg(r.ok ? { ok: true, text: "Cliente actualizado." } : { ok: false, text: staffError(r.fields ? Object.values(r.fields)[0] : r.error) });
        });
      }}>
        <fieldset disabled={!manage} className="space-y-3">
          <label className="block text-sm">Nombre<input name="name" required maxLength={120} defaultValue={c.full_name} className={input} /></label>
          <label className="block text-sm">Teléfono<input name="phone" type="tel" maxLength={20} defaultValue={c.phone ?? ""} className={input} /></label>
          <label className="block text-sm">Correo<input name="email" type="email" maxLength={160} defaultValue={c.email ?? ""} className={input} /></label>
          <label className="block text-sm">Notas internas<textarea name="notes" rows={4} maxLength={1000} defaultValue={c.admin_notes ?? ""} className="mt-1 block w-full rounded-xl border border-line bg-warm-white px-3 py-2" /></label>
          <p className="text-xs text-muted">No anotes datos de salud ni información sensible de menores.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="mkt" defaultChecked={c.marketing_consent} />Acepta recibir promociones (solo con su permiso)</label>
          {manage && <Button type="submit" size="sm" loading={pending}>Guardar</Button>}
        </fieldset>
        <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>
      </form>
    </Card>
  );
}

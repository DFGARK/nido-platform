"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";
import { registerForEvent } from "@/features/events/actions";

function newKey() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function RegisterForm({ eventId, max }: { eventId: string; max: number }) {
  const t = useTranslations("events");
  const tb = useTranslations("booking");
  const te = useTranslations("errors");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [spots, setSpots] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const idem = useRef("");

  if (code) return <p role="status" className="rounded-2xl bg-sage/20 p-4 text-sm font-medium text-forest">{t("registered", { code })}</p>;
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)} disabled={max <= 0}>{t("register")}</Button>;

  return (
    <form className="space-y-3 rounded-2xl border border-line bg-warm-white p-4" noValidate onSubmit={(e) => {
      e.preventDefault();
      if (!idem.current) idem.current = newKey();
      setError(null);
      start(async () => {
        const r = await registerForEvent({ eventId, name, phone, spots, idempotencyKey: idem.current });
        if (r.ok) setCode(r.data.code); else setError(r.error);
      });
    }}>
      <p className="font-medium">{t("registerTitle")}</p>
      <Field label={tb("contactName")} required>{(p) => <input {...p} className={inputClass} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />}</Field>
      <Field label={tb("contactPhone")} required>{(p) => <input {...p} className={inputClass} type="tel" autoComplete="tel" placeholder="+502" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} />}</Field>
      <Field label={t("spots")} required>{(p) => <input {...p} className={inputClass} type="number" min={1} max={Math.min(20, max)} value={spots} onChange={(e) => setSpots(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />}</Field>
      {error && <p role="alert" className="text-sm text-danger">{te.has(error) ? te(error) : te("generic")}</p>}
      <Button type="submit" loading={pending} className="w-full">{t("register")}</Button>
    </form>
  );
}

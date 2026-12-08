"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";
import { cn } from "@/lib/cn";
import { submitContact } from "@/features/events/actions";

export function ContactForm() {
  const t = useTranslations("contact");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const [f, setF] = useState({ name: "", phone: "", email: "", message: "", website: "" });
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  if (sent) return <p role="status" className="rounded-2xl bg-sage/20 p-6 text-center font-medium text-forest">{t("sent")}</p>;
  return (
    <form className="space-y-4" noValidate onSubmit={(e) => {
      e.preventDefault();
      if (f.website) return; // honeypot
      setError(null);
      start(async () => {
        const r = await submitContact({ name: f.name, phone: f.phone, email: f.email, message: f.message });
        if (r.ok) setSent(true); else setError(r.fields?.message ? "invalid_message" : r.fields ? Object.values(r.fields)[0] : r.error);
      });
    }}>
      <Field label={t("name")} required>{(p) => <input {...p} className={inputClass} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={120} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("phone")} hint={tc("optional")}>{(p) => <input {...p} className={inputClass} type="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} maxLength={20} />}</Field>
        <Field label={t("email")} hint={tc("optional")}>{(p) => <input {...p} className={inputClass} type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} maxLength={160} />}</Field>
      </div>
      <Field label={t("message")} required>{(p) => <textarea {...p} rows={5} className={cn(inputClass, "h-auto py-3")} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value.slice(0, 2000) })} />}</Field>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
      {error && <p role="alert" className="text-sm text-danger">{te.has(error) ? te(error) : te("generic")}</p>}
      <Button type="submit" loading={pending}>{t("send")}</Button>
    </form>
  );
}

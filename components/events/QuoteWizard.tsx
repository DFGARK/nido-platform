"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Stepper } from "@/components/ui/Stepper";
import { Field, inputClass } from "@/components/ui/Field";
import { DemoTag } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { formatQ } from "@/lib/currency";
import { addDays, fmtDate, localDay } from "@/lib/dates";
import { tx, type I18nText } from "@/lib/i18n/text";
import { whatsappLink } from "@/lib/integrations/whatsapp";
import { createEventInquiry, quoteEvent, type EventQuote } from "@/features/events/actions";

export interface QuotePackage { id: string; name: I18nText; base_price_cents: number | null; is_demo: boolean }
export interface QuoteExtra { id: string; name: I18nText; price_cents: number | null; pricing: "flat" | "per_child" | "per_guest"; is_demo: boolean }

function newKey() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function QuoteWizard({ packages, extras, whatsapp, enabled, initialPackage }: {
  packages: QuotePackage[]; extras: QuoteExtra[]; whatsapp: string | null; enabled: boolean; initialPackage?: string | null;
}) {
  const t = useTranslations("birthdays");
  const tb = useTranslations("booking");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const td = useTranslations("demo");
  const locale = useLocale() as "es" | "en";
  const [step, setStep] = useState(0);
  const minDate = addDays(localDay(), 1);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("15:00");
  const [children, setChildren] = useState(10);
  const [adults, setAdults] = useState(10);
  const [pkg, setPkg] = useState<string | null>(initialPackage ?? packages[0]?.id ?? null);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [decoration, setDecoration] = useState("");
  const [contact, setContact] = useState({ name: "", phone: "", email: "", notes: "" });
  const [accept, setAccept] = useState(false);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [quoteData, setQuoteData] = useState<{ key: string; quote: EventQuote | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string } | null>(null);
  const [pending, start] = useTransition();
  const idem = useRef("");
  const heading = useRef<HTMLHeadingElement>(null);
  const prevStep = useRef(0);

  // Let package cards above preselect a package via #quote-<id>
  useEffect(() => {
    const onPick = (e: Event) => { const id = (e as CustomEvent<string>).detail; if (packages.some((p) => p.id === id)) setPkg(id); };
    window.addEventListener("nido:pick-package", onPick);
    return () => window.removeEventListener("nido:pick-package", onPick);
  }, [packages]);
  useEffect(() => { if (prevStep.current !== step) { prevStep.current = step; heading.current?.focus(); } }, [step]);

  const extrasSel = extras.filter((x) => picked[x.id]).map((x) => ({ extra_id: x.id }));
  const quoteKey = JSON.stringify([pkg, children, adults, extrasSel]);
  const quote = quoteData?.key === quoteKey ? quoteData.quote : undefined;
  useEffect(() => {
    if (step < 1) return;
    let alive = true;
    quoteEvent({ packageId: pkg, extras: extrasSel, children, adults }).then((r) => { if (alive) setQuoteData({ key: quoteKey, quote: r.ok ? r.data : null }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, quoteKey]);

  const steps = [t("quoteStepEvent"), t("quoteStepPackage"), t("quoteStepContact"), t("quoteStepSummary")];

  if (!enabled) return <p className="rounded-2xl bg-surface-muted p-6 text-center text-muted">{te("events_disabled")}</p>;

  if (done) {
    const msg = `${locale === "es" ? "Hola, Nido. Quiero dar seguimiento a mi solicitud de cotización" : "Hi Nido, I'd like to follow up on my quote request"} ${done.code}.`;
    return (
      <div className="py-6 text-center" role="status">
        <p className="font-display text-3xl">{t("successTitle")}</p>
        <p className="mx-auto mt-3 max-w-md text-muted">{t("successBody", { code: done.code })}</p>
        <p className="font-display mt-6 text-4xl tracking-wide">{done.code}</p>
        <p className="mx-auto mt-4 max-w-md text-sm text-muted">{t("quoteSubtitle")}</p>
        {whatsapp ? (
          <a href={whatsappLink(whatsapp, msg) ?? undefined} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex rounded-full bg-forest px-6 py-3 font-medium text-warm-white">{tb("continueWhatsApp")}</a>
        ) : <p className="mx-auto mt-6 max-w-md text-sm text-warning">{tb("whatsAppMissing")}</p>}
      </div>
    );
  }

  const canNext = [!!date && date >= minDate && /^\d{2}:\d{2}$/.test(time) && children + adults >= 1, true, true, true][step];

  const validateContact = () => {
    const f: Record<string, string> = {};
    if (contact.name.trim().length < 2) f.name = te("invalid_name");
    if (!/^\+?[0-9 ()-]{7,20}$/.test(contact.phone.trim())) f.phone = te("invalid_phone");
    if (contact.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact.email.trim())) f.email = te("invalid_email");
    if (!accept) f.accept = te("policies_not_accepted");
    setFieldErr(f);
    return Object.keys(f).length === 0;
  };

  const submit = () => {
    if (!idem.current) idem.current = newKey();
    setError(null);
    start(async () => {
      const r = await createEventInquiry({
        packageId: pkg, date, start: time, children, adults, extras: extrasSel, decoration: decoration || undefined, notes: contact.notes || undefined,
        name: contact.name, phone: contact.phone, email: contact.email, acceptPolicies: true, idempotencyKey: idem.current,
      });
      if (r.ok) setDone({ code: r.data.code }); else setError(r.error);
    });
  };

  const count = (label: string, v: number, set: (n: number) => void) => (
    <div className="flex items-center justify-between rounded-2xl border border-line p-4">
      <span className="font-medium">{label}</span>
      <div className="flex items-center gap-3">
        <button type="button" className="h-11 w-11 rounded-full border border-line text-xl disabled:opacity-30" aria-label={`− ${label}`} disabled={v <= 0} onClick={() => set(Math.max(0, v - 1))}>−</button>
        <input type="number" inputMode="numeric" min={0} max={300} aria-label={label} value={v} onChange={(e) => set(Math.max(0, Math.min(300, Number(e.target.value) || 0)))}
          className="w-14 rounded-lg border border-line bg-warm-white py-1.5 text-center text-lg tabular-nums" />
        <button type="button" className="h-11 w-11 rounded-full border border-line text-xl" aria-label={`+ ${label}`} onClick={() => set(Math.min(300, v + 1))}>+</button>
      </div>
    </div>
  );

  return (
    <div>
      <Stepper steps={steps} current={step} label={tb("steps", { current: step + 1, total: steps.length })} />
      <h3 ref={heading} tabIndex={-1} className="font-display text-2xl outline-none">{steps[step]}</h3>
      {error && <p role="alert" className="mt-4 rounded-2xl bg-[#f6e1de] px-4 py-3 text-sm text-danger">{te.has(error) ? te(error) : te("generic")}</p>}

      {step === 0 && (
        <div className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("date")} required>{(p) => <input {...p} type="date" min={minDate} className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
            <Field label={t("time")} required>{(p) => <input {...p} type="time" step={1800} className={inputClass} value={time} onChange={(e) => setTime(e.target.value)} />}</Field>
          </div>
          {count(t("children"), children, setChildren)}
          {count(t("adults"), adults, setAdults)}
        </div>
      )}

      {step === 1 && (
        <div className="mt-6 space-y-6">
          <fieldset>
            <legend className="mb-2 text-sm font-medium">{t("package")}</legend>
            <div className="space-y-2">
              {[...packages.map((p) => ({ id: p.id as string | null, name: tx(p.name, locale), price: p.base_price_cents, demo: p.is_demo })), { id: null, name: t("noPackage"), price: null, demo: false }].map((p) => (
                <label key={p.id ?? "none"} className={cn("flex cursor-pointer items-center gap-3 rounded-2xl border p-4", pkg === p.id ? "border-forest bg-sage/15" : "border-line")}>
                  <input type="radio" name="pkg" className="h-5 w-5 accent-[var(--primary)]" checked={pkg === p.id} onChange={() => setPkg(p.id)} />
                  <span className="flex-1 font-medium">{p.name} {p.demo && <DemoTag label={td("badge")} className="ml-1" />}</span>
                  {p.id && <span className="text-sm text-muted">{p.price != null ? formatQ(p.price) : t("priceOnRequest")}</span>}
                </label>
              ))}
            </div>
          </fieldset>
          {extras.length > 0 && (
            <fieldset>
              <legend className="mb-2 text-sm font-medium">{t("extrasTitle")}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {extras.map((x) => (
                  <label key={x.id} className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border p-4", picked[x.id] ? "border-forest bg-sage/15" : "border-line")}>
                    <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--primary)]" checked={!!picked[x.id]} onChange={(e) => setPicked({ ...picked, [x.id]: e.target.checked })} />
                    <span className="flex-1"><span className="block font-medium">{tx(x.name, locale)}</span>
                      <span className="text-sm text-muted">{x.price_cents != null ? formatQ(x.price_cents) : t("priceOnRequest")}{x.pricing === "per_child" ? ` ${t("perChild")}` : x.pricing === "per_guest" ? ` ${t("perGuest")}` : ""}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <Field label={t("decoration")} hint={tc("optional")}>
            {(p) => <textarea {...p} rows={2} className={cn(inputClass, "h-auto py-3")} placeholder={t("decorationPlaceholder")} value={decoration} onChange={(e) => setDecoration(e.target.value.slice(0, 600))} />}
          </Field>
          <QuoteBox quote={quote} />
        </div>
      )}

      {step === 2 && (
        <form id="quote-contact" className="mt-6 space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); if (validateContact()) setStep(3); }}>
          <Field label={tb("contactName")} error={fieldErr.name} required>{(p) => <input {...p} className={inputClass} autoComplete="name" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} maxLength={120} />}</Field>
          <Field label={tb("contactPhone")} error={fieldErr.phone} required>{(p) => <input {...p} className={inputClass} type="tel" autoComplete="tel" placeholder="+502" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} maxLength={20} />}</Field>
          <Field label={tb("contactEmail")} error={fieldErr.email} hint={tc("optional")}>{(p) => <input {...p} className={inputClass} type="email" autoComplete="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} maxLength={160} />}</Field>
          <Field label={tb("notes")} hint={tc("optional")}>{(p) => <textarea {...p} rows={3} className={cn(inputClass, "h-auto py-3")} value={contact.notes} onChange={(e) => setContact({ ...contact, notes: e.target.value.slice(0, 1000) })} />}</Field>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--primary)]" checked={accept} onChange={(e) => setAccept(e.target.checked)} aria-invalid={!!fieldErr.accept} />
            <span>{tb("acceptPolicies")}{fieldErr.accept && <span role="alert" className="block text-danger">{fieldErr.accept}</span>}</span>
          </label>
          <p className="text-xs text-muted">{tb("noChildData")}</p>
        </form>
      )}

      {step === 3 && (
        <div className="mt-6 space-y-4">
          <dl className="divide-y divide-line rounded-2xl border border-line">
            <Row k={t("date")} v={`${fmtDate(date + "T12:00:00Z", locale, { dateStyle: "full", timeZone: "UTC" })} · ${time}`} />
            <Row k={t("quoteStepEvent")} v={`${tc("children", { count: children })} · ${tc("adults", { count: adults })}`} />
            <Row k={t("package")} v={pkg ? tx(packages.find((p) => p.id === pkg)?.name, locale) : t("noPackage")} />
            <Row k={tb("contactName")} v={`${contact.name} · ${contact.phone}`} />
          </dl>
          <QuoteBox quote={quote} />
          <p className="text-sm text-muted">{t("quoteSubtitle")}</p>
        </div>
      )}

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-6">
        <Button variant="ghost" onClick={() => { setError(null); setStep((s) => Math.max(0, s - 1)); }} disabled={step === 0 || pending}>{tc("back")}</Button>
        {step < 2 && <Button onClick={() => setStep(step + 1)} disabled={!canNext}>{tc("next")}</Button>}
        {step === 2 && <Button type="submit" form="quote-contact">{tc("next")}</Button>}
        {step === 3 && <Button onClick={submit} loading={pending} size="lg">{t("submit")}</Button>}
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="px-4 py-3"><dt className="text-sm text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>;
}

function QuoteBox({ quote }: { quote: EventQuote | null | undefined }) {
  const t = useTranslations("birthdays");
  const locale = useLocale() as "es" | "en";
  if (quote === undefined) return <div className="h-24 animate-pulse rounded-2xl bg-surface-muted" />;
  if (!quote) return null;
  return (
    <div className="rounded-2xl bg-cream p-4" aria-live="polite">
      <ul className="space-y-1 text-sm">
        {quote.lines.map((l, i) => (
          <li key={i} className="flex justify-between gap-3"><span>{tx(l.label, locale)}{l.quantity > 1 ? ` × ${l.quantity}` : ""}</span><span className="tabular-nums">{formatQ(l.total_cents)}</span></li>
        ))}
      </ul>
      <p className="mt-3 flex justify-between font-display text-xl">
        <span>{t("estimatedTotal")}</span>
        <span>{quote.total_cents != null ? formatQ(quote.total_cents) : t("priceOnRequest")}</span>
      </p>
      {quote.deposit_cents != null && quote.total_cents != null && (
        <p className="mt-1 flex justify-between text-sm text-muted"><span>{t("deposit")}</span><span>{formatQ(quote.deposit_cents)} · {t("balance")} {formatQ(quote.total_cents - quote.deposit_cents)}</span></p>
      )}
    </div>
  );
}

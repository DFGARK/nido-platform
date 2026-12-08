"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button, buttonClass } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { formatQ } from "@/lib/currency";
import { fmtDate, fmtTime, localDay } from "@/lib/dates";
import { tx, type I18nText } from "@/lib/i18n/text";
import { whatsappLink } from "@/lib/integrations/whatsapp";
import { Stepper } from "@/components/ui/Stepper";
import { Field, inputClass } from "@/components/ui/Field";
import {
  createReservation, getBookingQuote, getDaySlots, getMonthAvailability, markWhatsAppOpened, type DayStatus, type Slot,
} from "@/features/reservations/actions";

export interface WizardType {
  id: string; key: string; name: I18nText; description: I18nText; durations_minutes: number[];
  min_children: number; max_children: number; min_adults: number; max_adults: number;
}

type Quote = { total_cents: number; lines: { label: I18nText; amount_cents: number }[] };
type Created = { code: string; start_at: string; end_at: string; children: number; adults: number; hold_expires_at: string | null; price_estimate_cents: number | null };

const STATUS_STYLE: Record<string, string> = {
  available: "bg-warm-white border-sage text-text hover:bg-sage/20",
  limited: "bg-honey/25 border-honey text-text hover:bg-honey/40",
  full: "bg-surface-muted border-transparent text-muted line-through",
  closed: "bg-transparent border-transparent text-muted/60",
  blocked: "bg-surface-muted border-transparent text-muted",
  private_event: "bg-info/10 border-info/30 text-info",
  past: "bg-transparent border-transparent text-muted/40",
  out_of_range: "bg-transparent border-transparent text-muted/40",
};
const SELECTABLE = new Set(["available", "limited"]);

function newKey() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/[+/=]/g, (c) => (c === "+" ? "-" : c === "/" ? "_" : ""));
}

export function BookingWizard({ types, whatsapp, cancellationPolicy, bookingTerms, enabled }: {
  types: WizardType[]; whatsapp: string | null; cancellationPolicy: string; bookingTerms: string; enabled: boolean;
}) {
  const t = useTranslations("booking");
  const ts = useTranslations("status");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const locale = useLocale() as "es" | "en";
  const [step, setStep] = useState(0);
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? "");
  const type = types.find((x) => x.key === typeKey);
  const [minutes, setMinutes] = useState(type?.durations_minutes[0] ?? 60);
  const today = localDay();
  const [month, setMonth] = useState(today.slice(0, 8) + "01");
  const [monthData, setMonthData] = useState<{ key: string; days: DayStatus[] } | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [children, setChildren] = useState(Math.max(1, type?.min_children ?? 1));
  const [adults, setAdults] = useState(Math.max(1, type?.min_adults ?? 1));
  const [contact, setContact] = useState({ name: "", phone: "", email: "", notes: "" });
  const [accept, setAccept] = useState(false);
  const [quoteData, setQuoteData] = useState<{ key: string; quote: Quote | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [created, setCreated] = useState<Created | null>(null);
  const [pending, start] = useTransition();
  const idemRef = useRef<string>("");
  const headingRef = useRef<HTMLHeadingElement>(null);

  const stepNames = [t("stepType"), t("stepDate"), t("stepTime"), t("stepGuests"), t("stepContact"), t("stepSummary")];

  const prevStep = useRef(0);
  useEffect(() => { if (prevStep.current !== step) { prevStep.current = step; headingRef.current?.focus(); } }, [step]);

  // Month availability: fetched when the date step is visible; stale data is ignored via the key.
  const monthKey = `${typeKey}|${month}|${minutes}`;
  const days = monthData?.key === monthKey ? monthData.days : null;
  useEffect(() => {
    if (step !== 1 || !typeKey) return;
    let alive = true;
    getMonthAvailability({ type: typeKey, month, minutes }).then((r) => {
      if (!alive) return;
      if (r.ok) setMonthData({ key: monthKey, days: r.data }); else setError(r.error);
    });
    return () => { alive = false; };
  }, [step, typeKey, month, minutes, monthKey]);

  const loadSlots = (d: string) => {
    if (!type) return;
    setSlots(null); setSlot(null);
    start(async () => {
      const r = await getDaySlots({ type: type.key, day: d, minutes });
      if (r.ok) setSlots(r.data.slots); else setError(r.error);
    });
  };

  // Server quote for the summary step.
  const quoteKey = slot && type ? `${type.id}|${slot.start}|${minutes}|${children}|${adults}` : "";
  const quote = quoteData?.key === quoteKey ? quoteData.quote : undefined;
  useEffect(() => {
    if (step !== 5 || !type || !slot) return;
    let alive = true;
    getBookingQuote({ typeId: type.id, start: slot.start, minutes, children, adults })
      .then((r) => { if (alive) setQuoteData({ key: quoteKey, quote: r.ok ? r.data : null }); });
    return () => { alive = false; };
  }, [step, type, slot, minutes, children, adults, quoteKey]);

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
    if (!type || !slot) return;
    if (!idemRef.current) idemRef.current = newKey();
    setError(null);
    start(async () => {
      const r = await createReservation({
        type: type.key, start: slot.start, minutes, children, adults, name: contact.name, phone: contact.phone, email: contact.email,
        notes: contact.notes || undefined, acceptPolicies: accept, idempotencyKey: idemRef.current,
      });
      if (r.ok) { setCreated(r.data); return; }
      setError(r.error);
      // the slot may have just filled up: send the user back to pick another one
      if (["capacity_exceeded", "slot_blocked", "too_soon", "outside_opening_hours"].includes(r.error)) {
        idemRef.current = "";
        setStep(2);
        if (day) loadSlots(day);
      }
    });
  };

  const monthDays = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const lead = (first + 6) % 7; // weeks start Monday
    return { lead, list: days ?? [] };
  }, [month, days]);

  if (!enabled || !type) return <p className="rounded-3xl bg-surface p-8 text-center text-muted">{t("disabled")}</p>;

  if (created) {
    const msg = t("whatsAppMessage", {
      code: created.code, date: fmtDate(created.start_at, locale, { dateStyle: "full" }),
      time: `${fmtTime(created.start_at, locale)}–${fmtTime(created.end_at, locale)}`, children: created.children, adults: created.adults,
    });
    const link = whatsappLink(whatsapp, msg);
    return (
      <div className="animate-pop rounded-[28px] border border-line bg-surface p-7 text-center sm:p-10" role="status">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sage/40 text-2xl text-forest" aria-hidden="true">✓</div>
        <h2 className="font-display mt-4 text-3xl">{t("successTitle")}</h2>
        <p className="mx-auto mt-3 max-w-md text-muted">{t("successBody", { code: created.code })}</p>
        <p className="mt-6 font-display text-4xl tracking-wide">{created.code}</p>
        <p className="mt-2 text-sm text-muted">{fmtDate(created.start_at, locale, { dateStyle: "full" })} · {fmtTime(created.start_at, locale)}</p>
        {created.hold_expires_at && <p className="mt-2 text-sm text-muted">{t("holdNote", { time: fmtTime(created.hold_expires_at, locale) })}</p>}
        <div className="mt-8 flex flex-col items-center gap-3">
          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "lg")}
              onClick={() => markWhatsAppOpened({ code: created.code, idempotencyKey: idemRef.current })}>{t("continueWhatsApp")}</a>
          ) : <p className="max-w-sm text-sm text-warning">{t("whatsAppMissing")}</p>}
          <p className="max-w-sm text-xs text-muted">{t("whatsAppNote")}</p>
          <Link href="/reservations/status" className="mt-4 text-sm text-forest underline underline-offset-4">{t("checkStatus")}</Link>
        </div>
      </div>
    );
  }

  const canNext = [
    !!type,
    !!day,
    !!slot,
    children >= type.min_children && children <= type.max_children && adults >= type.min_adults && adults <= type.max_adults,
    true,
    true,
  ][step];

  return (
    <div className="rounded-[28px] border border-line bg-surface p-5 shadow-soft sm:p-8">
      <Stepper steps={stepNames} current={step} label={t("steps", { current: step + 1, total: stepNames.length })} />
      <h2 ref={headingRef} tabIndex={-1} className="font-display mt-6 text-2xl outline-none sm:text-3xl">{stepNames[step]}</h2>

      {error && <p role="alert" className="mt-4 rounded-2xl bg-[#f6e1de] px-4 py-3 text-sm text-danger">{te.has(error) ? te(error) : te("generic")}</p>}

      {step === 0 && (
        <div className="mt-6 space-y-3">
          <p className="text-muted">{t("chooseType")}</p>
          {types.map((bt) => (
            <label key={bt.key} className={cn("flex cursor-pointer gap-4 rounded-2xl border p-4 transition-colors", typeKey === bt.key ? "border-forest bg-sage/15" : "border-line hover:border-line-strong")}>
              <input type="radio" name="type" className="mt-1 h-5 w-5 accent-[var(--primary)]" checked={typeKey === bt.key}
                onChange={() => { setTypeKey(bt.key); setMinutes(bt.durations_minutes[0]); setDay(null); setSlot(null); }} />
              <span><span className="block font-medium">{tx(bt.name, locale)}</span><span className="text-sm text-muted">{tx(bt.description, locale)}</span></span>
            </label>
          ))}
          <div className="rounded-2xl border border-dashed border-line-strong p-4 text-sm text-muted">
            {t("birthdayHint")} <Link href="/birthdays#quote" className="font-medium text-forest underline underline-offset-4">{t("goToQuote")}</Link>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="mt-6">
          {type.durations_minutes.length > 1 && (
            <fieldset className="mb-6">
              <legend className="mb-2 text-sm font-medium">{t("chooseDuration")}</legend>
              <div className="flex flex-wrap gap-2">
                {type.durations_minutes.map((m) => (
                  <button key={m} type="button" aria-pressed={minutes === m} onClick={() => { setMinutes(m); setDay(null); setSlot(null); }}
                    className={cn("rounded-full border px-4 py-2 text-sm", minutes === m ? "border-forest bg-forest text-warm-white" : "border-line hover:border-line-strong")}>
                    {tc("minutes", { count: m })}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <div className="flex items-center justify-between">
            <button type="button" className={buttonClass("ghost", "sm")} aria-label={t("prevMonth")} disabled={month <= today.slice(0, 8) + "01"}
              onClick={() => setMonth(addMonth(month, -1))}>←</button>
            <p className="font-display text-xl first-letter:uppercase" aria-live="polite">{fmtDate(month + "T12:00:00Z", locale, { month: "long", year: "numeric", timeZone: "UTC" })}</p>
            <button type="button" className={buttonClass("ghost", "sm")} aria-label={t("nextMonth")} onClick={() => setMonth(addMonth(month, 1))}>→</button>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-xs text-muted" aria-hidden="true">
            {(locale === "es" ? ["L", "M", "M", "J", "V", "S", "D"] : ["M", "T", "W", "T", "F", "S", "S"]).map((d, i) => <span key={i}>{d}</span>)}
          </div>
          <div className="mt-1.5 grid grid-cols-7 gap-1.5" role="grid" aria-busy={!days}>
            {Array.from({ length: monthDays.lead }).map((_, i) => <span key={`l${i}`} />)}
            {!days && Array.from({ length: 30 }).map((_, i) => <span key={i} className="aspect-square animate-pulse rounded-xl bg-surface-muted" />)}
            {days?.map((d) => {
              const sel = SELECTABLE.has(d.status);
              return (
                <button key={d.day} type="button" disabled={!sel} onClick={() => { setDay(d.day); loadSlots(d.day); }}
                  aria-pressed={day === d.day} aria-label={`${fmtDate(d.day + "T12:00:00Z", locale, { dateStyle: "full", timeZone: "UTC" })}: ${ts(d.status)}`}
                  className={cn("flex aspect-square flex-col items-center justify-center rounded-xl border text-sm tabular-nums transition-colors",
                    STATUS_STYLE[d.status] ?? STATUS_STYLE.blocked, day === d.day && "!border-forest !bg-forest !text-warm-white")}>
                  {Number(d.day.slice(8))}
                  {d.status === "limited" && <span className="mt-0.5 h-1 w-1 rounded-full bg-warning" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted" aria-label={t("legend")}>
            {["available", "limited", "full", "private_event", "closed"].map((s) => (
              <li key={s} className="flex items-center gap-1.5"><span className={cn("h-3 w-3 rounded border", STATUS_STYLE[s])} aria-hidden="true" />{ts(s)}</li>
            ))}
          </ul>
        </div>
      )}

      {step === 2 && (
        <div className="mt-6">
          <p className="text-muted">{day && fmtDate(day + "T12:00:00Z", locale, { dateStyle: "full", timeZone: "UTC" })} · {tc("minutes", { count: minutes })}</p>
          {!slots && <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <span key={i} className="h-14 animate-pulse rounded-xl bg-surface-muted" />)}</div>}
          {slots && !slots.some((s) => SELECTABLE.has(s.status)) && <p className="mt-6 rounded-2xl bg-surface-muted p-5 text-center text-muted">{t("noSlots")}</p>}
          {slots && (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={t("chooseTime")}>
              {slots.filter((s) => s.status !== "past").map((s) => {
                const sel = SELECTABLE.has(s.status);
                return (
                  <button key={s.start} type="button" role="radio" aria-checked={slot?.start === s.start} disabled={!sel} onClick={() => setSlot(s)}
                    className={cn("flex flex-col items-center rounded-xl border px-2 py-2.5 text-sm", STATUS_STYLE[s.status] ?? STATUS_STYLE.blocked,
                      slot?.start === s.start && "!border-forest !bg-forest !text-warm-white")}>
                    <span className="font-medium tabular-nums">{fmtTime(s.start, locale)}</span>
                    <span className="text-[0.7rem] opacity-80">{typeof s.remaining === "number" && sel ? tc("spotsLeft", { count: s.remaining }) : ts(s.status)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="mt-6 space-y-5">
          <Counter label={t("childrenLabel")} value={children} min={type.min_children} max={type.max_children} onChange={setChildren} />
          <Counter label={t("adultsLabel")} value={adults} min={type.min_adults} max={type.max_adults} onChange={setAdults} />
          <p className="text-sm text-muted">{t("guestsHint")}</p>
        </div>
      )}

      {step === 4 && (
        <form className="mt-6 grid gap-4" onSubmit={(e) => { e.preventDefault(); if (validateContact()) setStep(5); }} noValidate id="contact-form">
          <Field label={t("contactName")} error={fieldErr.name} required>
            {(p) => <input {...p} className={inputClass} autoComplete="name" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} maxLength={120} />}
          </Field>
          <Field label={t("contactPhone")} error={fieldErr.phone} required>
            {(p) => <input {...p} className={inputClass} type="tel" inputMode="tel" autoComplete="tel" placeholder="+502" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} maxLength={20} />}
          </Field>
          <Field label={t("contactEmail")} error={fieldErr.email} hint={tc("optional")}>
            {(p) => <input {...p} className={inputClass} type="email" autoComplete="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} maxLength={160} />}
          </Field>
          <Field label={t("notes")} hint={tc("optional")}>
            {(p) => <textarea {...p} className={cn(inputClass, "h-auto py-3")} rows={3} placeholder={t("notesPlaceholder")} value={contact.notes} onChange={(e) => setContact({ ...contact, notes: e.target.value.slice(0, 500) })} />}
          </Field>
          <p className="text-sm text-muted">{t("noChildData")}</p>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--primary)]" checked={accept} onChange={(e) => setAccept(e.target.checked)}
              aria-invalid={!!fieldErr.accept} aria-describedby={fieldErr.accept ? "accept-err" : undefined} />
            <span>{t("acceptPolicies")} <Link href="/privacy" className="underline" target="_blank">↗</Link></span>
          </label>
          {fieldErr.accept && <p id="accept-err" className="text-sm text-danger">{fieldErr.accept}</p>}
        </form>
      )}

      {step === 5 && slot && (
        <div className="mt-6">
          <dl className="divide-y divide-line rounded-2xl border border-line">
            <Row k={t("stepType")} v={tx(type.name, locale)} />
            <Row k={t("stepDate")} v={fmtDate(slot.start, locale, { dateStyle: "full" })} />
            <Row k={t("stepTime")} v={`${fmtTime(slot.start, locale)} – ${fmtTime(slot.end, locale)}`} />
            <Row k={t("stepGuests")} v={`${tc("children", { count: children })} · ${tc("adults", { count: adults })}`} />
            <Row k={t("contactName")} v={`${contact.name} · ${contact.phone}`} />
            <div className="p-4">
              <dt className="text-sm text-muted">{t("estimate")}</dt>
              <dd className="mt-1">
                {quote === undefined && <span className="inline-block h-5 w-24 animate-pulse rounded bg-surface-muted" />}
                {quote === null && <span className="text-muted">{t("noPrice")}</span>}
                {quote && (
                  <>
                    <ul className="space-y-1 text-sm">{quote.lines.map((l, i) => <li key={i} className="flex justify-between"><span>{tx(l.label, locale)}</span><span className="tabular-nums">{formatQ(l.amount_cents)}</span></li>)}</ul>
                    <p className="mt-2 flex justify-between font-display text-xl"><span>{t("estimate")}</span><span>{formatQ(quote.total_cents)}</span></p>
                    <p className="mt-1 text-xs text-muted">{t("estimateNote")}</p>
                  </>
                )}
              </dd>
            </div>
          </dl>
          {cancellationPolicy && <div className="mt-4 rounded-2xl bg-surface-muted p-4 text-sm"><p className="font-medium">{t("cancellation")}</p><p className="mt-1 text-muted">{cancellationPolicy}</p></div>}
          {bookingTerms && <p className="mt-3 text-sm text-muted">{bookingTerms}</p>}
        </div>
      )}

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5">
        <Button variant="ghost" onClick={() => { setError(null); setStep((s) => Math.max(0, s - 1)); }} disabled={step === 0 || pending}>{tc("back")}</Button>
        {step < 4 && <Button onClick={() => { setError(null); setStep((s) => s + 1); }} disabled={!canNext || pending}>{tc("next")}</Button>}
        {step === 4 && <Button type="submit" form="contact-form">{tc("next")}</Button>}
        {step === 5 && <Button onClick={submit} loading={pending} size="lg">{pending ? t("submitting") : t("submit")}</Button>}
      </div>
    </div>
  );
}

function addMonth(m: string, n: number) {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex flex-col gap-1 p-4 sm:flex-row sm:justify-between"><dt className="text-sm text-muted">{k}</dt><dd className="font-medium sm:text-right">{v}</dd></div>;
}

function Counter({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const t = useTranslations("menu");
  return (
    <div className="flex items-center justify-between rounded-2xl border border-line p-4">
      <span className="font-medium" id={`c-${label}`}>{label}</span>
      <div className="flex items-center gap-1" role="group" aria-labelledby={`c-${label}`}>
        <button type="button" className="h-11 w-11 rounded-full border border-line text-xl disabled:opacity-30" aria-label={`${t("decrease")} ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
        <output className="w-10 text-center font-display text-2xl tabular-nums" aria-live="polite">{value}</output>
        <button type="button" className="h-11 w-11 rounded-full border border-line text-xl disabled:opacity-30" aria-label={`${t("increase")} ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      </div>
    </div>
  );
}

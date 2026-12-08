"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/Button";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Field, inputClass } from "@/components/ui/Field";
import { formatQ } from "@/lib/currency";
import { fmtDate, fmtTime } from "@/lib/dates";
import { tx } from "@/lib/i18n/text";
import { lookupReservation } from "@/features/reservations/actions";

type Found = NonNullable<Extract<Awaited<ReturnType<typeof lookupReservation>>, { ok: true }>["data"]>;

const TONE: Record<string, Tone> = {
  pending: "warning", confirmed: "success", checked_in: "info", in_progress: "info", completed: "sage",
  rejected: "danger", cancelled: "neutral", expired: "neutral", no_show: "neutral", draft: "neutral",
};

export function StatusLookup() {
  const t = useTranslations("booking");
  const ts = useTranslations("reservationStatus");
  const te = useTranslations("errors");
  const locale = useLocale() as "es" | "en";
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<Found | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await lookupReservation({ code: code.trim().toUpperCase(), phone });
      if (!r.ok) { setResult(undefined); setError(te.has(r.error) ? te(r.error) : te("generic")); return; }
      setResult(r.data);
    });
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label={t("statusCode")} required>
          {(p) => <input {...p} className={inputClass + " uppercase"} placeholder="NIDO-000000" value={code} onChange={(e) => setCode(e.target.value)} maxLength={20} autoComplete="off" />}
        </Field>
        <Field label={t("statusPhone")} required>
          {(p) => <input {...p} className={inputClass} type="tel" inputMode="tel" autoComplete="tel" placeholder="+502" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} />}
        </Field>
        <Button type="submit" disabled={pending || code.length < 5 || phone.length < 7} className="w-full">{t("statusLookup")}</Button>
      </form>
      <div aria-live="polite">
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {result === null && <p className="text-sm text-muted">{t("statusNotFound")}</p>}
        {result && (
          <div className="rounded-2xl border border-line bg-warm-white p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="whitespace-nowrap font-mono text-lg font-semibold">{result.code}</p>
              <Badge tone={TONE[result.status] ?? "neutral"} dot>{ts.has(result.status) ? ts(result.status) : result.status}</Badge>
            </div>
            <p className="mt-2 text-sm text-muted">{tx(result.type_name, locale)}</p>
            <p className="mt-3 font-medium">{fmtDate(result.start_at, locale, { weekday: "long", day: "numeric", month: "long" })} · {fmtTime(result.start_at, locale)}–{fmtTime(result.end_at, locale)}</p>
            <p className="text-sm text-muted">{t("childrenLabel")}: {result.children} · {t("adultsLabel")}: {result.adults}</p>
            {result.price_estimate_cents != null && <p className="mt-2 text-sm">{t("estimate")}: {formatQ(result.price_estimate_cents)}</p>}
          </div>
        )}
      </div>
      <Link href="/reservations" className="block text-center text-sm font-medium text-forest underline underline-offset-4">{t("newBooking")}</Link>
    </div>
  );
}

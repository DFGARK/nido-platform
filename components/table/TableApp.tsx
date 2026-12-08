"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MenuBrowser } from "@/components/menu/MenuBrowser";
import { type CartLine, type Category, type Product } from "@/components/menu/types";
import { NidoMark } from "@/components/branding/Logo";
import { Button } from "@/components/ui/Button";
import { Badge, type Tone } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { formatQ } from "@/lib/currency";
import { fmtTime } from "@/lib/dates";
import { tx } from "@/lib/i18n/text";
import { getGuestState, joinTable, placeOrder, requestService } from "@/features/table/actions";
import type { CartIssue, GuestState, TableInfo } from "@/features/table/types";

const ORDER_TONE: Record<string, Tone> = {
  pending_acceptance: "warning", new: "info", accepted: "info", in_preparation: "honey", ready: "success", delivered: "sage", cancelled: "danger", closed: "neutral",
};

function newKey() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function TableApp({ token, info, initialState, catalog, allergyNotice }: {
  token: string; info: TableInfo | null; initialState: GuestState | null; catalog: Category[]; allergyNotice: string;
}) {
  const t = useTranslations("table");
  const tm = useTranslations("menu");
  const te = useTranslations("errors");
  const td = useTranslations("demo");
  const [state, setState] = useState<GuestState | null>(initialState);
  const [ended, setEnded] = useState(false);

  const shell = (body: React.ReactNode, label?: string) => (
    <div className="mx-auto min-h-dvh max-w-2xl px-5 pb-32">
      <header className="flex items-center justify-between py-4">
        <span className="flex items-center gap-2"><NidoMark className="h-8 w-8" /><span className="font-display text-xl">nido</span></span>
        {label && <span className="rounded-full bg-ink px-3 py-1 text-sm font-medium text-warm-white">{t("title", { label })}</span>}
      </header>
      {body}
    </div>
  );

  const readOnlyMenu = (
    <div className="mt-8">
      <p className="mb-2 text-sm text-muted">{tm("viewOnly")}</p>
      <MenuBrowser categories={catalog} canOrder={false} allergyNotice={allergyNotice} stickyTop={0} demoLabel={td("badge")} />
    </div>
  );

  if (!info) return shell(<Notice tone="danger" text={t("notFound")} />);
  if (info.out_of_service) return shell(<><Notice text={t("outOfService")} />{readOnlyMenu}</>, info.table_label);
  if (!info.qr_ordering_enabled) return shell(<><Notice text={t("disabled")} />{readOnlyMenu}</>, info.table_label);
  if (!state) {
    if (!info.session_open && !info.self_start) return shell(<><Notice text={ended ? t("sessionEnded") : t("notOpen")} />{readOnlyMenu}</>, info.table_label);
    return shell(<JoinForm token={token} codeRequired={info.code_required} ended={ended} onJoined={setState} />, info.table_label);
  }
  return (
    <Ordering token={token} state={state} setState={setState} catalog={catalog} allergyNotice={allergyNotice}
      onEnded={() => { setState(null); setEnded(true); }} shell={shell} errorText={(c: string) => (te.has(c) ? te(c) : te("generic"))} />
  );
}

function Notice({ text, tone = "info" }: { text: string; tone?: "info" | "danger" }) {
  return <p role="status" className={cn("mt-6 rounded-2xl p-5 text-center", tone === "danger" ? "bg-[#f6e1de] text-danger" : "bg-surface-muted text-text")}>{text}</p>;
}

function JoinForm({ token, codeRequired, ended, onJoined }: { token: string; codeRequired: boolean; ended: boolean; onJoined: (s: GuestState) => void }) {
  const t = useTranslations("table");
  const te = useTranslations("errors");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const join = () => start(async () => {
    setError(null);
    const r = await joinTable({ token, code: codeRequired ? code : undefined });
    if (!r.ok) { setError(r.error === "invalid_code" || r.error === "invalid_input" ? t("invalidCode") : te.has(r.error) ? te(r.error) : te("generic")); return; }
    const s = await getGuestState({ token });
    if (s.ok) onJoined(s.data); else setError(te("generic"));
  });
  return (
    <div className="mt-10 text-center">
      {ended && <Notice text={t("sessionEnded")} />}
      <p className="font-display mt-8 text-4xl">{t("welcome")}</p>
      <h1 className="font-display mt-2 text-2xl text-forest">{t("joinTitle")}</h1>
      <p className="mx-auto mt-3 max-w-sm text-muted">{t("joinBody")}</p>
      <form className="mx-auto mt-8 max-w-xs space-y-4" onSubmit={(e) => { e.preventDefault(); join(); }}>
        {codeRequired && (
          <label className="block text-left">
            <span className="text-sm font-medium">{t("codePrompt")}</span>
            <input inputMode="numeric" autoComplete="one-time-code" pattern="\d*" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              aria-label={t("codeLabel")} aria-invalid={!!error || undefined}
              className="mt-2 block h-16 w-full rounded-2xl border border-line-strong bg-warm-white text-center font-mono text-3xl tracking-[0.5em] focus:border-forest focus:outline-none" />
          </label>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button type="submit" size="lg" className="w-full" loading={pending} disabled={codeRequired && code.length < 4}>{t("join")}</Button>
      </form>
    </div>
  );
}

function Ordering({ token, state, setState, catalog, allergyNotice, onEnded, shell, errorText }: {
  token: string; state: GuestState; setState: (s: GuestState) => void; catalog: Category[]; allergyNotice: string;
  onEnded: () => void; shell: (b: React.ReactNode, label?: string) => React.ReactNode; errorText: (c: string) => string;
}) {
  const t = useTranslations("table");
  const tc = useTranslations("cart");
  const tm = useTranslations("menu");
  const td = useTranslations("demo");
  const tos = useTranslations("orderStatus");
  const tis = useTranslations("itemStatus");
  const tco = useTranslations("common");
  const locale = useLocale() as "es" | "en";
  const storageKey = `nido_cart_${token.slice(0, 12)}`;
  const products = useMemo(() => new Map(catalog.flatMap((c) => c.products).map((p) => [p.id, p])), [catalog]);
  const [tab, setTab] = useState<"menu" | "orders">("menu");
  const [cart, setCart] = useState<CartLine[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(localStorage.getItem(storageKey) ?? "[]") as CartLine[]; } catch { return []; }
  });
  const [notes, setNotes] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [issues, setIssues] = useState<CartIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const idem = useRef<string>("");
  // the cart comes from localStorage: only render it after hydration
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);

  useEffect(() => { localStorage.setItem(storageKey, JSON.stringify(cart)); }, [cart, storageKey]);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 5000); return () => clearTimeout(id); }, [toast]);

  const refresh = useCallback(async () => {
    const r = await getGuestState({ token });
    if (r.ok) setState(r.data);
    else if (r.error === "guest_session_invalid") onEnded();
  }, [token, setState, onEnded]);

  // live updates: poll while the page is visible (realtime stream is added with the staff apps)
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 8000);
    const onVis = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [refresh]);

  const add = (p: Product, sel: { modifier_ids: string[]; quantity: number; notes: string; unit_cents: number }) => {
    idem.current = "";
    setCart((c) => {
      const key = `${p.id}|${[...sel.modifier_ids].sort().join(",")}|${sel.notes.trim()}`;
      const ex = c.find((l) => l.key === key);
      if (ex) return c.map((l) => (l.key === key ? { ...l, quantity: Math.min(20, l.quantity + sel.quantity) } : l));
      return [...c, { key, product_id: p.id, modifier_ids: sel.modifier_ids, quantity: sel.quantity, notes: sel.notes.trim(), unit_cents: sel.unit_cents }];
    });
    setToast(`${tx(p.name, locale)} ✓`);
  };
  const setQty = (key: string, q: number) => { idem.current = ""; setIssues([]); setCart((c) => (q <= 0 ? c.filter((l) => l.key !== key) : c.map((l) => (l.key === key ? { ...l, quantity: Math.min(20, q) } : l)))); };
  const count = cart.reduce((s, l) => s + l.quantity, 0);
  const subtotal = cart.reduce((s, l) => s + l.unit_cents * l.quantity, 0);

  const send = () => {
    if (!cart.length) return;
    if (!idem.current) idem.current = newKey();
    setError(null);
    start(async () => {
      const r = await placeOrder({
        token, idempotencyKey: idem.current, notes: notes.trim() || undefined,
        items: cart.map((l) => ({ product_id: l.product_id, quantity: l.quantity, modifier_ids: l.modifier_ids, notes: l.notes || undefined, expected_unit_cents: l.unit_cents })),
      });
      if (!r.ok) {
        if (r.error === "guest_session_invalid") { onEnded(); return; }
        setError(errorText(r.error)); return;
      }
      if (!r.data.ok) {
        const iss = r.data.issues;
        setIssues(iss);
        // adopt new server prices so the guest can review and resend
        setCart((c) => c.map((l, i) => { const p = iss.find((x) => x.index === i && x.code === "price_changed"); return p?.unit_cents != null ? { ...l, unit_cents: p.unit_cents } : l; }));
        idem.current = "";
        return;
      }
      setCart([]); setNotes(""); setIssues([]); idem.current = ""; setCartOpen(false); setTab("orders");
      setToast(r.data.status === "pending_acceptance" ? t("orderPendingApproval") : t("orderSentBody", { code: r.data.code }));
      void refresh();
    });
  };

  const ask = (kind: "call_waiter" | "request_bill" | "assistance") => start(async () => {
    const r = await requestService({ token, kind });
    if (r.ok) { setToast(r.data.already_pending ? t("requestPending") : t("requestSent")); void refresh(); }
    else if (r.error === "guest_session_invalid") onEnded();
    else setToast(errorText(r.error));
  });

  const issueText = (i: number) => {
    const iss = issues.filter((x) => x.index === i);
    if (!iss.length) return null;
    if (iss.some((x) => x.code === "product_unavailable" || x.code === "modifier_unavailable" || x.code === "product_not_found")) return tc("unavailableItem");
    if (iss.some((x) => x.code === "price_changed")) return tc("priceChanged");
    return tc("selectionError");
  };
  const pendingKinds = new Set(state.requests.map((r) => r.kind));
  const tableTotal = state.orders.filter((o) => o.status !== "cancelled").reduce((s, o) => s + o.total_cents, 0);

  return shell(
    <>
      <div className="sticky top-0 z-40 -mx-5 bg-bg/95 px-5 pb-2 pt-1 backdrop-blur">
        <div className="grid grid-cols-2 rounded-full bg-surface-muted p-1" role="tablist">
          {(["menu", "orders"] as const).map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={cn("rounded-full py-2.5 text-sm font-medium transition-colors", tab === k ? "bg-warm-white shadow-soft" : "text-muted")}>
              {k === "menu" ? t("tabMenu") : t("tabOrders")}{k === "orders" && state.orders.length > 0 && <span className="ml-1.5 rounded-full bg-forest px-1.5 text-xs text-warm-white">{state.orders.length}</span>}
            </button>
          ))}
        </div>
      </div>

      {tab === "menu" && (
        <div className="mt-2">
          <MenuBrowser categories={catalog} canOrder allergyNotice={allergyNotice} onAdd={add} stickyTop={56} demoLabel={td("badge")} />
        </div>
      )}

      {tab === "orders" && (
        <div className="mt-6 space-y-6">
          <section aria-labelledby="svc-h" className="rounded-3xl border border-line bg-surface p-5">
            <h2 id="svc-h" className="font-display text-xl">{t("actions")}</h2>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(["call_waiter", "request_bill", "assistance"] as const).map((k) => (
                <Button key={k} variant={pendingKinds.has(k) ? "soft" : "secondary"} onClick={() => ask(k)} disabled={pending}>
                  {t(k === "call_waiter" ? "callWaiter" : k === "request_bill" ? "requestBill" : "assistance")}{pendingKinds.has(k) ? " ✓" : ""}
                </Button>
              ))}
            </div>
          </section>
          {state.orders.length === 0 ? <p className="py-10 text-center text-muted">{t("ordersEmpty")}</p> : (
            <>
              <ul className="space-y-4" aria-live="polite">
                {state.orders.map((o) => (
                  <li key={o.id} className="rounded-3xl border border-line bg-surface p-5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium">{t("orderCode", { code: o.code })} <span className="text-sm text-muted">· {fmtTime(o.created_at, locale)}</span></p>
                      <Badge tone={ORDER_TONE[o.status] ?? "neutral"} dot>{tos(o.status)}</Badge>
                    </div>
                    {o.status === "pending_acceptance" && <p className="mt-2 text-sm text-warning">{t("orderPendingApproval")}</p>}
                    <ul className="mt-3 space-y-2 text-sm">
                      {o.items.map((i, k) => (
                        <li key={k} className="flex items-start justify-between gap-3">
                          <span><span className="tabular-nums">{i.quantity}×</span> {tx(i.name, locale)}
                            {i.modifiers.length > 0 && <span className="block text-xs text-muted">{i.modifiers.map((m) => tx(m, locale)).join(", ")}</span>}</span>
                          <span className="shrink-0 text-xs text-muted">{tis(i.status)}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 border-t border-line pt-3 text-right font-medium tabular-nums">{formatQ(o.total_cents)}</p>
                  </li>
                ))}
              </ul>
              <p className="flex justify-between rounded-2xl bg-cream px-5 py-4 font-display text-xl"><span>{t("accountTotal")}</span><span>{formatQ(tableTotal)}</span></p>
            </>
          )}
        </div>
      )}

      {mounted && count > 0 && !cartOpen && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-40 px-4 pt-3">
          <button onClick={() => setCartOpen(true)} className="mx-auto flex w-full max-w-2xl items-center justify-between rounded-full bg-forest px-6 py-4 text-warm-white shadow-lift animate-slide-up">
            <span className="font-medium">{tc("view")} · {tc("items", { count })}</span>
            <span className="tabular-nums">{formatQ(subtotal)}</span>
          </button>
        </div>
      )}

      {cartOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="cart-h"
          onClick={(e) => { if (e.target === e.currentTarget) setCartOpen(false); }} onKeyDown={(e) => { if (e.key === "Escape") setCartOpen(false); }}>
          <div className="pb-safe max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-surface p-6 animate-slide-up sm:rounded-[28px]">
            <div className="flex items-center justify-between">
              <h2 id="cart-h" className="font-display text-2xl">{tc("title")}</h2>
              <button onClick={() => setCartOpen(false)} className="h-10 w-10 rounded-full bg-surface-muted text-xl" aria-label={tco("close")} autoFocus>×</button>
            </div>
            {cart.length === 0 ? <p className="py-10 text-center text-muted">{tc("empty")}</p> : (
              <ul className="mt-4 divide-y divide-line">
                {cart.map((l, i) => {
                  const p = products.get(l.product_id);
                  const mods = p ? p.groups.flatMap((g) => g.modifiers.filter((m) => l.modifier_ids.includes(m.id)).map((m) => tx(m.name, locale))) : [];
                  const iss = issueText(i);
                  return (
                    <li key={l.key} className="py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium">{p ? tx(p.name, locale) : "—"}</p>
                          {mods.length > 0 && <p className="text-sm text-muted">{mods.join(", ")}</p>}
                          {l.notes && <p className="text-sm italic text-muted">“{l.notes}”</p>}
                          {iss && <p role="alert" className="mt-1 text-sm text-danger">{iss}</p>}
                        </div>
                        <p className="shrink-0 tabular-nums">{formatQ(l.unit_cents * l.quantity)}</p>
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <button className="h-9 w-9 rounded-full border border-line" aria-label={`${tm("decrease")} ${p ? tx(p.name, locale) : ""}`} onClick={() => setQty(l.key, l.quantity - 1)}>−</button>
                        <span className="w-6 text-center tabular-nums" aria-live="polite">{l.quantity}</span>
                        <button className="h-9 w-9 rounded-full border border-line" aria-label={`${tm("increase")} ${p ? tx(p.name, locale) : ""}`} onClick={() => setQty(l.key, l.quantity + 1)} disabled={l.quantity >= 20}>+</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {cart.length > 0 && (
              <>
                <label className="mt-4 block">
                  <span className="text-sm font-medium">{tc("orderNotes")}</span>
                  <textarea rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1 block w-full rounded-xl border border-line bg-warm-white p-3" />
                </label>
                <p className="mt-4 flex justify-between font-display text-xl"><span>{tc("total")}</span><span className="tabular-nums">{formatQ(subtotal)}</span></p>
                <p className="text-xs text-muted">{tc("serverTotalNote")} {tc("saved")}</p>
                {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
                <Button size="lg" className="mt-5 w-full" onClick={send} loading={pending}>{pending ? tc("sending") : tc("send")}</Button>
              </>
            )}
          </div>
        </div>
      )}

      {toast && <div role="status" className="fixed bottom-24 left-1/2 z-[60] max-w-[90vw] text-center -translate-x-1/2 rounded-full bg-ink px-5 py-2.5 text-sm text-warm-white shadow-lift animate-fade">{toast}</div>}
    </>,
    state.table_label,
  );
}


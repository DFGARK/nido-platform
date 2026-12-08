"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Product } from "./types";
import { defaultSelection, selectionValid, unitPrice } from "./types";
import { formatQ } from "@/lib/currency";
import { tx } from "@/lib/i18n/text";
import { Button } from "@/components/ui/Button";
import { PhotoFrame } from "@/components/branding/PhotoFrame";
import { cn } from "@/lib/cn";

export function ProductSheet({
  product, onClose, onAdd, canOrder, allergyNotice, initial,
}: {
  product: Product; onClose: () => void; canOrder: boolean; allergyNotice?: string;
  onAdd?: (sel: { modifier_ids: string[]; quantity: number; notes: string; unit_cents: number }) => void;
  initial?: { modifier_ids: string[]; quantity: number; notes: string };
}) {
  const t = useTranslations("menu");
  const tc = useTranslations("common");
  const locale = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const [sel, setSel] = useState<string[]>(initial?.modifier_ids ?? defaultSelection(product));
  const [qty, setQty] = useState(initial?.quantity ?? 1);
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const unit = useMemo(() => unitPrice(product, sel), [product, sel]);
  const valid = selectionValid(product, sel);
  const available = product.orderable && !product.sold_out;

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    const onCancel = (e: Event) => { e.preventDefault(); onClose(); };
    d?.addEventListener("cancel", onCancel);
    return () => d?.removeEventListener("cancel", onCancel);
  }, [onClose]);

  const toggle = (groupId: string, modId: string) => {
    const g = product.groups.find((x) => x.id === groupId)!;
    setSel((cur) => {
      const inGroup = g.modifiers.map((m) => m.id);
      const has = cur.includes(modId);
      if (g.max_select === 1) return [...cur.filter((x) => !inGroup.includes(x)), ...(has && g.min_select === 0 ? [] : [modId])];
      if (has) return cur.filter((x) => x !== modId);
      if (cur.filter((x) => inGroup.includes(x)).length >= g.max_select) return cur;
      return [...cur, modId];
    });
  };

  return (
    <dialog ref={dialog} aria-labelledby="ps-title" onClick={(e) => e.target === dialog.current && onClose()}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-[28px] bg-surface p-0 text-text backdrop:bg-ink/40 backdrop:backdrop-blur-[2px] sm:m-auto sm:max-w-lg sm:rounded-[28px] open:animate-slide-up sm:open:animate-pop">
      <div className="flex max-h-[92dvh] flex-col">
        <div className="overflow-y-auto">
          <div className="relative">
            <PhotoFrame src={product.image_url} alt={tx(product.name, locale)} scene="food" shape="rounded" className="aspect-[16/10] w-full rounded-none" sizes="512px" />
            <button type="button" onClick={onClose} aria-label={tc("close")}
              className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-warm-white/90 text-xl shadow-soft">×</button>
          </div>
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <h2 id="ps-title" className="font-display text-2xl leading-tight">{tx(product.name, locale)}</h2>
              <span className="shrink-0 pt-1 font-medium tabular-nums">{formatQ(product.price_cents)}</span>
            </div>
            {tx(product.description, locale) && <p className="mt-2 text-muted">{tx(product.description, locale)}</p>}
            {!available && <p className="mt-3 inline-flex rounded-full bg-[#f6e1de] px-3 py-1 text-sm font-medium text-danger">{product.sold_out ? t("soldOut") : t("unavailable")}</p>}
            {product.allergens.length > 0 && (
              <div className="mt-4 text-sm">
                <span className="font-medium">{t("allergens")}: </span>
                {product.allergens.filter((a) => a.level === "contains").map((a) => tx(a.name, locale)).join(", ")}
                {product.allergens.some((a) => a.level === "may_contain") && (
                  <span className="text-muted"> · {t("mayContain")}: {product.allergens.filter((a) => a.level === "may_contain").map((a) => tx(a.name, locale)).join(", ")}</span>
                )}
              </div>
            )}
            {allergyNotice && <p className="mt-2 text-xs text-muted">{allergyNotice}</p>}

            {canOrder && available && product.groups.map((g) => (
              <fieldset key={g.id} className="mt-6">
                <legend className="flex w-full items-center justify-between">
                  <span className="font-medium">{tx(g.name, locale)}</span>
                  <span className={cn("rounded-full px-2 py-0.5 text-xs", g.min_select > 0 ? "bg-honey/40 text-coffee" : "bg-surface-muted text-muted")}>
                    {g.min_select > 0 ? t("requiredGroup") : t("optionalGroup")} · {g.max_select === 1 ? t("chooseOne") : t("chooseUpTo", { count: g.max_select })}
                  </span>
                </legend>
                <div className="mt-2 divide-y divide-line rounded-2xl border border-line">
                  {g.modifiers.map((m) => {
                    const checked = sel.includes(m.id);
                    return (
                      <label key={m.id} className={cn("flex cursor-pointer items-center gap-3 px-4 py-3", m.sold_out && "cursor-not-allowed opacity-50")}>
                        <input type={g.max_select === 1 ? "radio" : "checkbox"} name={g.id} checked={checked} disabled={m.sold_out}
                          onChange={() => toggle(g.id, m.id)} className="h-5 w-5 accent-[var(--primary)]" />
                        <span className="flex-1">{tx(m.name, locale)}{m.sold_out && ` · ${t("soldOut")}`}</span>
                        {m.price_delta_cents !== 0 && <span className="text-sm tabular-nums text-muted">+{formatQ(m.price_delta_cents)}</span>}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            {canOrder && available && (
              <div className="mt-6">
                <label htmlFor="ps-notes" className="font-medium">{t("notes")} <span className="text-sm font-normal text-muted">({tc("optional")})</span></label>
                <textarea id="ps-notes" value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 300))} rows={2} placeholder={t("notesPlaceholder")}
                  className="mt-2 w-full rounded-2xl border border-line bg-warm-white px-4 py-3 outline-none focus:border-forest" />
              </div>
            )}
          </div>
        </div>

        {canOrder && available && onAdd && (
          <div className="flex items-center gap-3 border-t border-line bg-surface px-5 pt-3 pb-safe sm:px-6">
            <div className="flex items-center rounded-full border border-line" role="group" aria-label={t("quantity")}>
              <button type="button" className="h-11 w-11 rounded-full text-xl disabled:opacity-40" aria-label={t("decrease")} disabled={qty <= 1} onClick={() => setQty((q) => q - 1)}>−</button>
              <span className="w-8 text-center tabular-nums" aria-live="polite">{qty}</span>
              <button type="button" className="h-11 w-11 rounded-full text-xl disabled:opacity-40" aria-label={t("increase")} disabled={qty >= 20} onClick={() => setQty((q) => q + 1)}>+</button>
            </div>
            <Button className="flex-1" size="lg" disabled={!valid}
              onClick={() => onAdd({ modifier_ids: sel, quantity: qty, notes: notes.trim(), unit_cents: unit })}>
              {initial ? t("update", { price: formatQ(unit * qty) }) : t("addToCart", { price: formatQ(unit * qty) })}
            </Button>
          </div>
        )}
      </div>
    </dialog>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Category, Product } from "./types";
import { ProductSheet } from "./ProductSheet";
import { formatQ } from "@/lib/currency";
import { tx } from "@/lib/i18n/text";
import { cn } from "@/lib/cn";
import { PhotoFrame } from "@/components/branding/PhotoFrame";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function MenuBrowser({
  categories, canOrder, allergyNotice, onAdd, stickyTop = 64, demoLabel,
}: {
  categories: Category[]; canOrder: boolean; allergyNotice?: string; stickyTop?: number; demoLabel?: string;
  onAdd?: (p: Product, sel: { modifier_ids: string[]; quantity: number; notes: string; unit_cents: number }) => void;
}) {
  const t = useTranslations("menu");
  const locale = useLocale();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(categories[0]?.slug ?? "");
  const [open, setOpen] = useState<Product | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    if (!q.trim()) return categories;
    const n = norm(q.trim());
    return categories
      .map((c) => ({ ...c, products: c.products.filter((p) => norm(`${tx(p.name, locale)} ${tx(p.description, locale)} ${p.tags.join(" ")}`).includes(n)) }))
      .filter((c) => c.products.length);
  }, [categories, q, locale]);
  const featured = useMemo(() => categories.flatMap((c) => c.products).filter((p) => p.featured), [categories]);

  // scroll-spy
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-menu-section]"));
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (vis) setActive((vis.target as HTMLElement).dataset.menuSection!);
    }, { rootMargin: `-${stickyTop + 60}px 0px -60% 0px` });
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [filtered, stickyTop]);
  useEffect(() => {
    const el = navRef.current?.querySelector<HTMLElement>(`[data-tab="${active}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [active]);
  useEffect(() => {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h) document.getElementById(`cat-${h}`)?.scrollIntoView();
  }, []);

  const close = useCallback(() => setOpen(null), []);

  return (
    <div>
      <div className="sticky z-30 -mx-5 border-b border-line bg-cream/95 px-5 pb-3 pt-3 backdrop-blur-md sm:mx-0 sm:px-0" style={{ top: stickyTop }}>
        <label className="relative block">
          <span className="sr-only">{t("search")}</span>
          <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="9" cy="9" r="6" /><path d="m14 14 4 4" strokeLinecap="round" />
          </svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")}
            className="h-12 w-full rounded-full border border-line bg-warm-white pl-11 pr-4 outline-none focus:border-forest" />
        </label>
        {!q && (
          <div ref={navRef} className="no-scrollbar mt-3 flex gap-2 overflow-x-auto" role="tablist" aria-label={t("title")}>
            {categories.map((c) => (
              <a key={c.id} href={`#cat-${c.slug}`} data-tab={c.slug} role="tab" aria-selected={active === c.slug}
                className={cn("shrink-0 rounded-full px-4 py-2 text-sm transition-colors",
                  active === c.slug ? "bg-ink text-warm-white" : "bg-surface-muted text-text hover:bg-sand/50")}>
                {tx(c.name, locale)}
              </a>
            ))}
          </div>
        )}
      </div>

      {!q && featured.length > 0 && (
        <section className="mt-8" aria-labelledby="featured-h">
          <h2 id="featured-h" className="font-display text-2xl">{t("featured")}</h2>
          <ul className="no-scrollbar -mx-5 mt-4 flex snap-x scroll-px-5 gap-4 overflow-x-auto px-5 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0">
            {featured.map((p) => (
              <li key={p.id} className="w-44 shrink-0 snap-start">
                <button type="button" onClick={() => setOpen(p)} className="group block w-full text-left">
                  <PhotoFrame src={p.image_url} alt={tx(p.name, locale)} scene="coffee" shape="arch" className="aspect-[4/5] w-full" sizes="176px" />
                  <span className="mt-2 block font-medium leading-tight">{tx(p.name, locale)}</span>
                  <span className="text-sm tabular-nums text-muted">{formatQ(p.price_cents)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {q && !filtered.length && <p className="mt-10 text-center text-muted">{t("searchEmpty", { query: q })}</p>}

      {filtered.map((c) => (
        <section key={c.id} id={`cat-${c.slug}`} data-menu-section={c.slug} className="mt-10" style={{ scrollMarginTop: stickyTop + 120 }}>
          <h2 className="font-display text-2xl sm:text-3xl">{tx(c.name, locale)}</h2>
          {tx(c.description, locale) && <p className="mt-1 text-muted">{tx(c.description, locale)}</p>}
          <ul className="mt-4 divide-y divide-line">
            {c.products.map((p) => {
              const unavailable = !p.orderable || p.sold_out;
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => setOpen(p)} className="group flex w-full items-center gap-4 py-4 text-left">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn("font-medium", unavailable && "text-muted")}>{tx(p.name, locale)}</span>
                        {unavailable && <span className="rounded-full bg-[#f6e1de] px-2 py-0.5 text-xs font-medium text-danger">{p.sold_out ? t("soldOut") : t("unavailable")}</span>}
                        {p.tags.slice(0, 2).map((tag) => <span key={tag} className="rounded-full bg-sage/25 px-2 py-0.5 text-xs text-forest">{tag}</span>)}
                      </div>
                      {tx(p.description, locale) && <p className="mt-1 line-clamp-2 text-sm text-muted">{tx(p.description, locale)}</p>}
                      <p className="mt-1.5 text-sm font-medium tabular-nums">{formatQ(p.price_cents)}{p.is_demo && demoLabel && <span className="ml-2 text-[0.65rem] font-semibold uppercase tracking-wider text-warning">{demoLabel}</span>}</p>
                    </div>
                    <PhotoFrame src={p.image_url} alt="" scene={c.slug.includes("cafe") ? "coffee" : "food"} shape="rounded"
                      className={cn("h-20 w-20 shrink-0 rounded-2xl transition-transform group-hover:scale-[1.03]", unavailable && "opacity-60 grayscale")} sizes="80px" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {open && (
        <ProductSheet product={open} onClose={close} canOrder={canOrder} allergyNotice={allergyNotice}
          onAdd={onAdd ? (sel) => { onAdd(open, sel); setOpen(null); } : undefined} />
      )}
    </div>
  );
}

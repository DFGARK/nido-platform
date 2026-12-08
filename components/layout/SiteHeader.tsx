"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { NidoLogo } from "@/components/branding/Logo";
import { buttonClass } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

type Item = { href: string; key: "home" | "playroom" | "menu" | "birthdays" | "events" | "about" | "contact" };

export function SiteHeader({ showEvents }: { showEvents: boolean }) {
  const t = useTranslations("nav");
  const tc = useTranslations("common");
  const locale = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const items: Item[] = [
    { href: "/", key: "home" },
    { href: "/playroom", key: "playroom" },
    { href: "/menu", key: "menu" },
    { href: "/birthdays", key: "birthdays" },
    ...(showEvents ? [{ href: "/events", key: "events" } as Item] : []),
    { href: "/about", key: "about" },
    { href: "/contact", key: "contact" },
  ];
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // close the drawer when the route changes (state adjusted during render, not in an effect)
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); setOpen(false); }
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", onKey); };
  }, [open]);

  const other = locale === "es" ? "en" : "es";

  return (
    <header className={cn("sticky top-0 z-40 transition-[background,box-shadow] duration-300",
      scrolled || open ? "bg-cream/92 shadow-[0_1px_0_var(--border)] backdrop-blur-md" : "bg-transparent")}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 lg:h-[4.5rem] lg:px-8">
        <Link href="/" className="rounded-lg">
          <NidoLogo />
          <span className="sr-only"> — {t("home")}</span>
        </Link>

        <nav aria-label={t("main")} className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {items.map((it) => (
              <li key={it.key}>
                <Link href={it.href} aria-current={isActive(it.href) ? "page" : undefined}
                  className={cn("relative rounded-full px-3.5 py-2 text-[0.93rem] text-text/80 transition-colors hover:text-text",
                    isActive(it.href) && "text-text after:absolute after:inset-x-3.5 after:-bottom-0.5 after:h-[2px] after:rounded-full after:bg-honey")}>
                  {t(it.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <Link href={pathname} locale={other} className="hidden rounded-full px-3 py-2 text-sm font-medium text-muted hover:text-text sm:inline-flex"
            hrefLang={other}>
            <span className={cn(locale === "es" && "text-text")}>ES</span>
            <span aria-hidden="true" className="mx-1 text-line-strong">/</span>
            <span className={cn(locale === "en" && "text-text")}>EN</span>
            <span className="sr-only"> — {tc("language")}: {tc("switchTo")}</span>
          </Link>
          <Link href="/reservations" className={buttonClass("primary", "sm", "hidden sm:inline-flex")}>{t("book")}</Link>
          <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-surface-muted lg:hidden"
            aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? t("closeMenu") : t("openMenu")} onClick={() => setOpen((v) => !v)}>
            <span className="relative block h-3.5 w-5" aria-hidden="true">
              <span className={cn("absolute left-0 h-[2px] w-5 rounded bg-text transition-transform duration-300", open ? "top-1.5 rotate-45" : "top-0")} />
              <span className={cn("absolute left-0 top-1.5 h-[2px] w-5 rounded bg-text transition-opacity", open && "opacity-0")} />
              <span className={cn("absolute left-0 h-[2px] w-5 rounded bg-text transition-transform duration-300", open ? "top-1.5 -rotate-45" : "top-3")} />
            </span>
          </button>
        </div>
      </div>

      <div id="mobile-nav" hidden={!open} className="lg:hidden">
        <nav aria-label={t("main")} className="paper h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line bg-cream px-5 pb-10 pt-4 animate-fade">
          <ul className="flex flex-col">
            {items.map((it, i) => (
              <li key={it.key} className="border-b border-line/70" style={{ animationDelay: `${i * 30}ms` }}>
                <Link href={it.href} aria-current={isActive(it.href) ? "page" : undefined}
                  className={cn("flex items-center justify-between py-4 font-display text-2xl", isActive(it.href) ? "text-forest" : "text-text")}>
                  {t(it.key)}
                  {isActive(it.href) && <span className="h-2 w-2 rounded-full bg-honey" aria-hidden="true" />}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-col gap-3">
            <Link href="/reservations" className={buttonClass("primary", "lg")}>{t("book")}</Link>
            <Link href={pathname} locale={other} hrefLang={other} className={buttonClass("secondary", "lg")}>
              {tc("language")}: {tc("switchTo")}
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}

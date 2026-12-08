"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NidoMark } from "@/components/branding/Logo";
import { Icon } from "@/components/staff/Icon";
import { ADMIN_NAV, APPS, type NavItem } from "@/components/staff/nav";
import { signOut } from "@/features/auth/actions";
import { cn } from "@/lib/cn";

export function AdminShell({ children, perms, isOwner, name, roles, isDemo, unread }: {
  children: React.ReactNode; perms: string[]; isOwner: boolean; name: string; roles: string; isDemo: boolean; unread: number;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); setOpen(false); }
  const allowed = (i: NavItem) => isOwner || !i.perms || i.perms.some((p) => perms.includes(p));
  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  const nav = (
    <nav aria-label="Administración" className="flex h-full flex-col gap-6 overflow-y-auto p-4">
      {ADMIN_NAV.map((g) => {
        const items = g.items.filter(allowed);
        if (!items.length) return null;
        return (
          <div key={g.group}>
            <p className="px-3 text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-muted">{g.group}</p>
            <ul className="mt-2 space-y-0.5">
              {items.map((i) => (
                <li key={i.href}>
                  <Link href={i.href} aria-current={active(i.href) ? "page" : undefined}
                    className={cn("flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                      active(i.href) ? "bg-forest text-warm-white" : "text-text hover:bg-surface-muted")}>
                    <Icon name={i.icon} />{i.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {APPS.some(allowed) && (
        <div>
          <p className="px-3 text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-muted">Operación</p>
          <ul className="mt-2 grid grid-cols-2 gap-2">
            {APPS.filter(allowed).map((i) => (
              <li key={i.href}>
                <Link href={i.href} className="flex flex-col items-center gap-1 rounded-xl border border-line bg-warm-white px-2 py-3 text-xs font-medium hover:border-forest">
                  <Icon name={i.icon} />{i.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-auto border-t border-line pt-4">
        <p className="px-3 text-sm font-medium">{name}</p>
        <p className="px-3 text-xs text-muted">{roles}</p>
        <form action={signOut}><button className="mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted hover:bg-surface-muted"><Icon name="out" />Cerrar sesión</button></form>
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="sticky top-0 hidden h-dvh border-r border-line bg-surface lg:block">
        <Link href="/admin" className="flex items-center gap-2 px-7 pb-2 pt-6"><NidoMark className="h-8 w-8" /><span className="font-display text-xl">Nido Business</span></Link>
        <div className="h-[calc(100dvh-72px)]">{nav}</div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-bg/90 px-4 py-3 backdrop-blur lg:px-8">
          <button className="rounded-xl p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Abrir menú"><Icon name="menu" /></button>
          <span className="font-display text-lg lg:hidden">Nido Business</span>
          {isDemo && <span className="rounded border border-dashed border-warning/60 bg-[#fbf1dc] px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-warning">Datos de demostración</span>}
          <Link href="/admin/notifications" className="relative ml-auto rounded-full p-2 hover:bg-surface-muted" aria-label={`Notificaciones${unread ? `: ${unread} sin leer` : ""}`}>
            <Icon name="bell" />
            {unread > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-danger px-1 text-center text-[0.65rem] font-semibold text-warm-white">{unread > 99 ? "99+" : unread}</span>}
          </Link>
        </header>
        <main id="main" className="px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <button className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} aria-label="Cerrar menú" />
          <div className="absolute inset-y-0 left-0 w-[280px] bg-surface shadow-lift animate-slide-up">{nav}</div>
        </div>
      )}
    </div>
  );
}

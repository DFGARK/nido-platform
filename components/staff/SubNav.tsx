import Link from "next/link";
import { cn } from "@/lib/cn";

/** Section tabs for admin modules (server component; the page passes the current href). */
export function SubNav({ items, current }: { items: { href: string; label: string }[]; current: string }) {
  return (
    <nav aria-label="Secciones" className="mb-6 flex flex-wrap gap-1 border-b border-line">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i.href === current ? "page" : undefined}
          className={cn("-mb-px border-b-2 px-4 py-2 text-sm transition-colors", i.href === current ? "border-forest font-medium text-forest" : "border-transparent text-muted hover:text-text")}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

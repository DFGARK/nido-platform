"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

/** URL-driven filter controls (GET params), so lists stay shareable and server-rendered. */
export function Filters({ fields }: { fields: ({ name: string; label: string } & ({ type: "select"; options: [string, string][] } | { type: "date" | "search" }))[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const set = (name: string, value: string) => {
    const p = new URLSearchParams(params.toString());
    if (value) p.set(name, value); else p.delete(name);
    p.delete("page");
    start(() => router.replace(`${pathname}?${p.toString()}`));
  };
  return (
    <div className="mb-4 flex flex-wrap items-end gap-3" aria-busy={pending}>
      {fields.map((f) => (
        <label key={f.name} className="text-sm">
          <span className="mb-1 block text-muted">{f.label}</span>
          {f.type === "select" ? (
            <select defaultValue={params.get(f.name) ?? ""} onChange={(e) => set(f.name, e.target.value)} className="h-10 rounded-xl border border-line bg-warm-white px-3">
              <option value="">Todos</option>
              {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          ) : f.type === "date" ? (
            <input type="date" defaultValue={params.get(f.name) ?? ""} onChange={(e) => set(f.name, e.target.value)} className="h-10 rounded-xl border border-line bg-warm-white px-3" />
          ) : (
            <input type="search" defaultValue={params.get(f.name) ?? ""} placeholder="Buscar…" onKeyDown={(e) => { if (e.key === "Enter") set(f.name, (e.target as HTMLInputElement).value); }}
              onBlur={(e) => set(f.name, e.target.value)} className="h-10 w-48 rounded-xl border border-line bg-warm-white px-3" />
          )}
        </label>
      ))}
    </div>
  );
}

export function Pager({ page, total, per = 50 }: { page: number; total: number; per?: number }) {
  const params = useSearchParams();
  const pages = Math.max(1, Math.ceil(total / per));
  if (pages <= 1) return null;
  const href = (p: number) => { const q = new URLSearchParams(params.toString()); q.set("page", String(p)); return `?${q}`; };
  return (
    <nav className="mt-4 flex items-center justify-end gap-2 text-sm" aria-label="Paginación">
      <span className="text-muted">Página {page} de {pages} · {total} registros</span>
      {page > 1 && <a className="rounded-full border border-line px-3 py-1" href={href(page - 1)}>Anterior</a>}
      {page < pages && <a className="rounded-full border border-line px-3 py-1" href={href(page + 1)}>Siguiente</a>}
    </nav>
  );
}

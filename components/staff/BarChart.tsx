/**
 * Single-series bar chart (HTML, no library). One hue (forest), 4px rounded data-ends on a
 * baseline, 2px gaps, hover/focus tooltip per bar, and a data table under <details> so the
 * values are never color- or hover-only.
 */
export function BarChart({ data, label, format, caption }: { data: { key: string; label: string; value: number }[]; label: string; format: (v: number) => string; caption: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (data.length === 0) return <p className="text-sm text-muted">Sin datos en el periodo.</p>;
  return (
    <figure>
      <div className="flex h-44 items-end gap-[2px] border-b border-line-strong" role="img" aria-label={`${caption}. Máximo ${format(max)}.`}>
        {data.map((d) => (
          <div key={d.key} className="group relative flex h-full flex-1 items-end" tabIndex={0} aria-label={`${d.label}: ${format(d.value)}`}>
            <div className="w-full rounded-t-[4px] bg-forest/85 transition-colors group-hover:bg-forest group-focus:bg-forest" style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? 2 : 0 }} />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs text-warm-white group-hover:block group-focus:block">
              {d.label} · {format(d.value)}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted"><span>{data[0].label}</span>{data.length > 1 && <span>{data[data.length - 1].label}</span>}</div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted">Ver tabla</summary>
        <table className="mt-2 w-full"><thead><tr className="text-left text-xs text-muted"><th className="py-1 font-medium">{label}</th><th className="py-1 text-right font-medium">Valor</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.key} className="border-t border-line"><td className="py-1">{d.label}</td><td className="py-1 text-right tabular-nums">{format(d.value)}</td></tr>)}</tbody></table>
      </details>
      <figcaption className="sr-only">{caption}</figcaption>
    </figure>
  );
}

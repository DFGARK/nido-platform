import { cn } from "@/lib/cn";

/** Progress indicator for multi-step flows. Text label is always present for screen readers. */
export function Stepper({ steps, current, label }: { steps: string[]; current: number; label: string }) {
  return (
    <nav aria-label={label} className="mb-6">
      <p className="mb-2 text-sm font-medium text-muted" aria-live="polite">{label}</p>
      <ol className="flex gap-1.5">
        {steps.map((s, i) => (
          <li key={s} className="flex-1" aria-current={i === current ? "step" : undefined}>
            <span className={cn("block h-1.5 rounded-full transition-colors", i < current ? "bg-forest" : i === current ? "bg-honey" : "bg-line")} aria-hidden="true" />
            <span className={cn("mt-1.5 hidden text-xs sm:block", i === current ? "font-semibold text-text" : "text-muted")}>{s}</span>
            <span className="sr-only">{s}{i < current ? " ✓" : ""}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

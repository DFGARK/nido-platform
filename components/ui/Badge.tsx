import { cn } from "@/lib/cn";

export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "sage" | "honey" | "rose";

const tones: Record<Tone, string> = {
  neutral: "bg-surface-muted text-text border-line",
  success: "bg-[#e5efe3] text-success border-[#c9dcc4]",
  warning: "bg-[#f8ecd2] text-warning border-[#ecd6a6]",
  danger: "bg-[#f6e1de] text-danger border-[#e9c2bd]",
  info: "bg-[#e2eaf1] text-info border-[#c6d5e2]",
  sage: "bg-sage/25 text-forest border-sage/50",
  honey: "bg-honey/35 text-coffee border-honey/60",
  rose: "bg-rose/35 text-coffee border-rose/60",
};

/** Status pill: always text + optional dot, never color alone. */
export function Badge({ tone = "neutral", children, dot, className }: { tone?: Tone; children: React.ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium", tones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}

export function DemoTag({ label = "Demo", className }: { label?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded border border-dashed border-warning/60 bg-[#fbf1dc] px-1.5 py-px text-[0.65rem] font-semibold uppercase tracking-wider text-warning", className)}>
      {label}
    </span>
  );
}

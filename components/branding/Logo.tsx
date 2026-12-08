import { cn } from "@/lib/cn";

/** Provisional NIDO mark: woven nest + egg. Replace with the official logo (public/branding). */
export function NidoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cn("shrink-0", className)}>
      <ellipse cx="24" cy="22" rx="7.2" ry="9" fill="var(--nido-warm-white)" stroke="var(--nido-coffee)" strokeWidth="1.6" />
      <path d="M7 25c3 10 11 15 17 15s14-5 17-15" fill="none" stroke="var(--nido-coffee)" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M9.5 28.5c4 5 9 7.5 14.5 7.5s10.5-2.5 14.5-7.5" fill="none" stroke="var(--nido-sage)" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 32.5c3.5 3 7.5 4.3 12 4.3s8.5-1.3 12-4.3" fill="none" stroke="var(--nido-honey)" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M5.5 24.5c2-.8 4.2-.6 6 .4M42.5 24.5c-2-.8-4.2-.6-6 .4" stroke="var(--nido-coffee)" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function NidoLogo({ className, subtitle = true }: { className?: string; subtitle?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <NidoMark className="h-9 w-9" />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[1.6rem] font-semibold tracking-tight text-coffee" style={{ fontVariationSettings: '"SOFT" 100, "WONK" 1' }}>
          nido
        </span>
        {subtitle && <span className="mt-0.5 text-[0.62rem] font-medium uppercase tracking-[0.22em] text-muted">Playroom &amp; Coffee</span>}
      </span>
    </span>
  );
}

import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "soft" | "honey";
export type ButtonSize = "sm" | "md" | "lg";

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra?: string) {
  return cn(
    "inline-flex select-none items-center justify-center gap-2 rounded-full font-medium transition-[background,color,box-shadow,transform] duration-150",
    "active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
    size === "sm" && "h-9 px-4 text-sm",
    size === "md" && "h-11 px-5 text-[0.95rem]",
    size === "lg" && "h-12 px-7 text-base",
    variant === "primary" && "bg-primary text-warm-white shadow-[0_1px_0_rgb(255_255_255/0.15)_inset] hover:bg-primary-hover",
    variant === "secondary" && "border border-line-strong bg-surface text-text hover:border-coffee/40 hover:bg-warm-white",
    variant === "ghost" && "text-text hover:bg-surface-muted",
    variant === "soft" && "bg-sage/30 text-forest hover:bg-sage/45",
    variant === "honey" && "bg-honey text-ink hover:bg-[#dfbd74]",
    variant === "danger" && "bg-danger text-white hover:bg-danger/90",
    extra,
  );
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean };

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = "primary", size = "md", loading, className, children, disabled, ...rest }, ref,
) {
  return (
    <button ref={ref} className={buttonClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
      {children}
    </button>
  );
});

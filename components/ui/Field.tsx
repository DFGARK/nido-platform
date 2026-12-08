"use client";

import { useId } from "react";

export const inputClass =
  "block h-12 w-full rounded-xl border border-line-strong bg-warm-white px-4 text-base text-text placeholder:text-muted/70 focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/30 aria-[invalid=true]:border-danger disabled:opacity-60";

export interface FieldControlProps {
  id: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  required?: boolean;
}

/** Accessible label + hint + error wrapper. Child is a render prop receiving the wiring props. */
export function Field({ label, error, hint, required, children }: {
  label: string; error?: string; hint?: string; required?: boolean;
  children: (p: FieldControlProps) => React.ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="flex items-baseline gap-2 text-sm font-medium text-text">
        {label}
        {required && <span className="text-danger" aria-hidden="true">*</span>}
        {hint && <span id={hintId} className="text-xs font-normal text-muted">{hint}</span>}
      </label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy, required })}
      {error && <p id={errId} role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}

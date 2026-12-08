import { cn } from "@/lib/cn";

/** Delicate line illustrations (leaves, branches) used sparingly as brand details. */
export function Sprig({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 60" aria-hidden="true" className={cn("pointer-events-none", className)} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <path d="M4 52C30 44 62 30 116 8" />
      <path d="M28 44c-2-8 2-15 10-18 1 8-3 15-10 18Z" />
      <path d="M50 35c-1-9 4-15 12-17 0 8-4 14-12 17Z" />
      <path d="M74 25c0-8 5-13 13-14-1 8-6 13-13 14Z" />
      <path d="M36 42c7 3 14 2 19-3-7-3-14-1-19 3Z" />
      <path d="M60 32c7 2 13 0 17-5-7-2-13 0-17 5Z" />
    </svg>
  );
}

export function Blob({ className, variant = 1 }: { className?: string; variant?: 1 | 2 | 3 }) {
  const d = {
    1: "M52 4c22 2 42 18 44 41s-14 45-38 49S8 84 4 60 30 2 52 4Z",
    2: "M47 2c26-2 50 16 49 41S76 96 50 97 2 80 3 52 21 4 47 2Z",
    3: "M58 6c20 6 38 22 36 44S68 92 44 94 4 74 6 48 38 0 58 6Z",
  }[variant];
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={cn("pointer-events-none", className)} preserveAspectRatio="none">
      <path d={d} fill="currentColor" />
    </svg>
  );
}

export function Squiggle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 16" aria-hidden="true" className={cn("pointer-events-none", className)} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path d="M2 10c10-8 20 8 30 0s20 8 30 0 20 8 30 0 20 8 30 0 8-4 14-2" />
    </svg>
  );
}

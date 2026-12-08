"use client";

import { buttonClass } from "@/components/ui/Button";

/** Preselects a package in the quote wizard and scrolls to it. */
export function PickPackageButton({ id, children, variant = "primary" }: { id: string; children: React.ReactNode; variant?: "primary" | "secondary" }) {
  return (
    <a href="#quote" className={buttonClass(variant, "md", "w-full")}
      onClick={() => window.dispatchEvent(new CustomEvent("nido:pick-package", { detail: id }))}>
      {children}
    </a>
  );
}

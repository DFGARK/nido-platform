import { getTranslations } from "next-intl/server";
import type { LiveStatus } from "@/features/site/queries";
import { cn } from "@/lib/cn";

const dot: Record<string, string> = {
  available: "bg-success", limited: "bg-warning", full: "bg-danger", private_event: "bg-info",
  temporarily_closed: "bg-danger", outside_hours: "bg-ink-soft",
};

export async function LiveStatusBadge({ status, className }: { status: LiveStatus; className?: string }) {
  if (!status) return null;
  const t = await getTranslations("status");
  const tc = await getTranslations("common");
  return (
    <span className={cn("inline-flex items-center gap-2 rounded-full border border-line bg-warm-white/90 px-3.5 py-1.5 text-sm shadow-soft backdrop-blur", className)}>
      <span className={cn("h-2 w-2 rounded-full", dot[status.status], status.status !== "outside_hours" && "live-dot")} aria-hidden="true" />
      <span className="text-muted">{t("playroomNow")}:</span>
      <strong className="font-medium">{t(status.status)}</strong>
      {typeof status.remaining === "number" && status.status !== "outside_hours" && (
        <span className="text-muted">· {tc("spotsLeft", { count: status.remaining })}</span>
      )}
    </span>
  );
}

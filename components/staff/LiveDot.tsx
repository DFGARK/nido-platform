export function LiveDot({ online }: { online: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs" role="status">
      <span className={online ? "live-dot h-2 w-2 rounded-full bg-success" : "h-2 w-2 rounded-full bg-warning"} aria-hidden="true" />
      {online ? "En vivo" : "Reconectando…"}
    </span>
  );
}

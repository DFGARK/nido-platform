"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { useReason } from "@/components/staff/useReason";
import { orderAction, setItemStatus } from "@/features/staff/order-actions";

export function OrderAdminActions({ orderId, status, paid, lines }: { orderId: string; status: string; paid: number; lines: { id: string; label: string; status: string }[] }) {
  const router = useRouter();
  const [ask, dialog] = useReason();
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    const r = await fn(); setErr(r.ok ? null : r.error === "order_has_payments" ? "El pedido tiene pagos: anula o reembolsa primero desde Caja." : r.error === "forbidden" ? "No tienes permiso." : "No se pudo completar la acción.");
    router.refresh();
  });
  const open = !["cancelled", "closed", "delivered"].includes(status);
  return (
    <div className="space-y-3">
      {dialog}
      {open && (
        <div className="flex flex-wrap gap-2">
          {status === "pending_acceptance" && <Button size="sm" loading={pending} onClick={() => run(() => orderAction({ orderId, action: "approve" }))}>Aprobar</Button>}
          <Button size="sm" variant="danger" disabled={paid > 0} loading={pending} onClick={async () => { const reason = await ask("Cancelar pedido", "Se cancelan todos los productos y queda en auditoría."); if (reason) run(() => orderAction({ orderId, action: "cancel", reason })); }}>Cancelar pedido</Button>
        </div>
      )}
      {open && lines.filter((l) => !["cancelled", "delivered"].includes(l.status)).length > 0 && (
        <details className="text-sm"><summary className="cursor-pointer text-muted">Cancelar un producto</summary>
          <ul className="mt-2 space-y-1">{lines.filter((l) => !["cancelled", "delivered"].includes(l.status)).map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2"><span>{l.label}</span>
              <button className="text-xs text-danger underline" onClick={async () => { const reason = await ask(`Cancelar ${l.label}`); if (reason) run(() => setItemStatus({ itemId: l.id, status: "cancelled", reason })); }}>Cancelar</button></li>
          ))}</ul>
        </details>
      )}
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
    </div>
  );
}

"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { markAllRead } from "@/features/admin/notifications-actions";

export function MarkAllRead() {
  const [pending, start] = useTransition();
  return <Button variant="secondary" loading={pending} onClick={() => start(async () => { await markAllRead({}); })}>Marcar todo como leído</Button>;
}

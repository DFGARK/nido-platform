"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { rpc } from "@/lib/db";
import { zEmail, zIdem, zName, zPhone, zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";

const zIso = z.string().datetime({ offset: true });

export const rescheduleReservation = staffAction("reservations.manage", z.object({
  id: zUuid, start: zIso, minutes: z.number().int().min(15).max(720), children: z.number().int().min(0).max(200), adults: z.number().int().min(0).max(200),
  reason: z.string().trim().max(300).optional(),
}), async (i, ctx) => {
  await rpc(ctx, "public.staff_reservation_reschedule", [i.id, i.start, i.minutes, i.children, i.adults, i.reason || null]);
  revalidatePath(`/admin/reservations/${i.id}`); return true;
});

/** Staff-created booking (phone, WhatsApp, front desk). The database applies the same capacity rules as the web. */
export const staffCreateReservation = staffAction("reservations.manage", z.object({
  type: z.string().regex(/^[a-z_]{2,30}$/), start: zIso, minutes: z.number().int().min(15).max(720),
  children: z.number().int().min(0).max(200), adults: z.number().int().min(0).max(200),
  name: zName, phone: zPhone, email: zEmail, notes: z.string().trim().max(500).optional(),
  source: z.enum(["phone", "whatsapp", "staff", "walk_in"]), confirm: z.boolean(), idempotencyKey: zIdem,
}), async (i, ctx, s) => {
  const r = await rpc<{ ok: true; reservation_id: string; code: string }>(ctx, "public.create_reservation",
    [s.staff.business_id, i.type, i.start, i.minutes, i.children, i.adults, { name: i.name, phone: i.phone, email: i.email || null },
      i.notes || null, true, i.idempotencyKey, i.source, i.confirm]);
  revalidatePath("/admin/reservations"); return r;
});

export const createBlock = staffAction("reservations.manage", z.object({
  resourceId: zUuid.nullable(), start: zIso, end: zIso, kind: z.enum(["manual", "maintenance", "holiday", "private_event"]),
  reduction: z.number().int().min(1).max(500).nullable(), reason: z.string().trim().min(3, "reason_required").max(300),
}).refine((b) => b.start < b.end, { message: "end_before_start", path: ["end"] }), async (i, ctx, s) => {
  const id = await rpc<string>(ctx, "public.staff_create_block", [s.staff.business_id, i.resourceId, i.start, i.end, i.kind, i.reduction, i.reason]);
  revalidatePath("/admin/reservations/blocks"); return { id };
});

export const deleteBlock = staffAction("reservations.manage", z.object({ id: zUuid }), async (i, ctx) => {
  await rpc(ctx, "public.staff_delete_block", [i.id]);
  revalidatePath("/admin/reservations/blocks"); return true;
});

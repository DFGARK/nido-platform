"use server";

import { z } from "zod";
import { rpc } from "@/lib/db";
import { zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";
import { receptionData } from "./reception";

export const loadReception = staffAction(["reception.operate", "reservations.view"], z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
  async ({ day }, ctx, s) => receptionData(ctx, s.staff.business_id, day));

export const walkIn = staffAction("reception.operate", z.object({
  label: z.string().trim().min(1).max(60), children: z.number().int().min(0).max(60), adults: z.number().int().min(0).max(60),
  minutes: z.number().int().min(15).max(720).nullable(), overrideReason: z.string().max(300).optional(),
}), async (i, ctx, s) => rpc<{ ok: true; visit_id: string; override: boolean }>(ctx, "public.reception_walk_in",
  [s.staff.business_id, i.label, i.children, i.adults, i.minutes, i.overrideReason ?? null]));

export const extendVisit = staffAction("reception.operate", z.object({ visitId: zUuid, minutes: z.number().int().min(-480).max(480), reason: z.string().max(300).optional() }),
  async (i, ctx) => { await rpc(ctx, "public.reception_extend_visit", [i.visitId, i.minutes, i.reason ?? null]); return true; });

export const checkout = staffAction("reception.operate", z.object({ visitId: zUuid }),
  async (i, ctx) => rpc<{ ok: true; minutes: number; over_minutes: number }>(ctx, "public.reception_checkout", [i.visitId]));

export const reservationTransition = staffAction(["reception.operate", "reservations.manage"], z.object({
  reservationId: zUuid, to: z.enum(["confirmed", "rejected", "cancelled", "checked_in", "in_progress", "completed", "no_show"]), reason: z.string().max(300).optional(),
}), async (i, ctx) => rpc<{ ok: true; status: string }>(ctx, "public.staff_reservation_transition", [i.reservationId, i.to, i.reason ?? null]));

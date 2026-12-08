"use server";

import { z } from "zod";
import { anon, rpc } from "@/lib/db";
import { action, zEmail, zIdem, zName, zPhone } from "@/lib/actions";
import { getBusiness } from "@/features/site/queries";

const zDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const zType = z.string().regex(/^[a-z_]{2,30}$/);

export type DayStatus = { day: string; status: string };
export type Slot = { start: string; end: string; status: string; remaining: number | null };

export const getMonthAvailability = action(z.object({ type: zType, month: zDay, minutes: z.number().int().min(15).max(720).optional() }),
  async ({ type, month, minutes }) => {
    const b = await getBusiness();
    const r = await rpc<{ days: DayStatus[] } | null>(anon, "public.booking_month", [b.id, type, month, minutes ?? null]);
    return r?.days ?? [];
  });

export const getDaySlots = action(z.object({ type: zType, day: zDay, minutes: z.number().int().min(15).max(720).optional() }),
  async ({ type, day, minutes }) => {
    const b = await getBusiness();
    const r = await rpc<{ slots: Slot[]; minutes: number } | null>(anon, "public.booking_day_slots", [b.id, type, day, minutes ?? null]);
    return r ?? { slots: [], minutes: minutes ?? 60 };
  });

export const getBookingQuote = action(z.object({ typeId: z.string().uuid(), start: z.string().datetime({ offset: true }), minutes: z.number().int(), children: z.number().int().min(0).max(50), adults: z.number().int().min(0).max(50) }),
  async ({ typeId, start, minutes, children, adults }) =>
    rpc<{ total_cents: number; lines: { label: { es: string; en?: string }; amount_cents: number; is_demo?: boolean }[] } | null>(
      anon, "public.booking_quote", [typeId, start, minutes, children, adults]));

export const createReservation = action(z.object({
  type: zType, start: z.string().datetime({ offset: true }), minutes: z.number().int().min(15).max(720),
  children: z.number().int().min(0).max(50), adults: z.number().int().min(0).max(50),
  name: zName, phone: zPhone, email: zEmail, notes: z.string().max(500).optional(),
  acceptPolicies: z.literal(true, { message: "policies_not_accepted" }), idempotencyKey: zIdem,
}), async (i) => {
  const b = await getBusiness();
  return rpc<{ ok: true; reservation_id: string; code: string; status: string; start_at: string; end_at: string; children: number; adults: number; price_estimate_cents: number | null; hold_expires_at: string | null; replayed?: boolean }>(
    anon, "public.create_reservation",
    [b.id, i.type, i.start, i.minutes, i.children, i.adults, { name: i.name, phone: i.phone, email: i.email || null }, i.notes ?? null, true, i.idempotencyKey, "web", false]);
});

export const markWhatsAppOpened = action(z.object({ code: z.string().max(20), idempotencyKey: zIdem }), async ({ code, idempotencyKey }) => {
  const b = await getBusiness();
  await rpc(anon, "public.reservation_mark_whatsapp_opened", [b.id, code, idempotencyKey]);
  return true;
});

export const lookupReservation = action(z.object({ code: z.string().trim().min(5).max(20), phone: zPhone }), async ({ code, phone }) => {
  const b = await getBusiness();
  return rpc<{ code: string; status: string; type_name: { es: string; en?: string }; start_at: string; end_at: string; children: number; adults: number; price_estimate_cents: number | null } | null>(
    anon, "public.reservation_public_status", [b.id, code, phone]);
});

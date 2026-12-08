"use server";

import { z } from "zod";
import { anon, rpc } from "@/lib/db";
import { action, zEmail, zIdem, zName, zPhone, zUuid } from "@/lib/actions";
import { getBusiness } from "@/features/site/queries";
import type { I18nText } from "@/lib/i18n/text";

export type EventQuote = {
  lines: { kind: string; label: I18nText; quantity: number; unit_cents: number; total_cents: number }[];
  total_cents: number | null; partial_total_cents: number; requires_quote: boolean; deposit_cents: number | null;
};

const zExtras = z.array(z.object({ extra_id: zUuid, quantity: z.number().int().min(1).max(50).optional() })).max(30);
const zGuests = { children: z.number().int().min(0).max(300), adults: z.number().int().min(0).max(300) };

export const quoteEvent = action(z.object({ packageId: zUuid.nullable(), extras: zExtras, ...zGuests }), async (i) => {
  const b = await getBusiness();
  return rpc<EventQuote>(anon, "public.event_quote", [b.id, i.packageId, i.children, i.adults, JSON.stringify(i.extras)]);
});

export const createEventInquiry = action(z.object({
  packageId: zUuid.nullable(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), start: z.string().regex(/^\d{2}:\d{2}$/),
  extras: zExtras, ...zGuests, decoration: z.string().max(600).optional(), notes: z.string().max(1000).optional(),
  name: zName, phone: zPhone, email: zEmail, acceptPolicies: z.literal(true, { message: "policies_not_accepted" }), idempotencyKey: zIdem,
}), async (i) => {
  const b = await getBusiness();
  return rpc<{ ok: true; code: string; estimate: EventQuote; starts_at: string; replayed?: boolean }>(anon, "public.create_event_inquiry", [
    b.id, i.packageId, i.date, i.start, i.children, i.adults, JSON.stringify(i.extras), i.decoration ?? null, i.notes ?? null,
    { name: i.name, phone: i.phone, email: i.email || null }, true, i.idempotencyKey]);
});

export const registerForEvent = action(z.object({
  eventId: zUuid, name: zName, phone: zPhone, spots: z.number().int().min(1).max(20), notes: z.string().max(300).optional(), idempotencyKey: zIdem,
}), async (i) => rpc<{ ok: true; code: string }>(anon, "public.register_public_event", [i.eventId, i.name, i.phone, i.spots, i.notes ?? null, i.idempotencyKey]));

export const submitContact = action(z.object({ name: zName, phone: z.union([z.literal(""), zPhone]), email: zEmail, message: z.string().trim().min(5).max(2000) }),
  async (i) => {
    const b = await getBusiness();
    await rpc(anon, "public.submit_contact_message", [b.id, i.name, i.phone || null, i.email || null, i.message]);
    return true;
  });

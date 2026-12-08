"use server";

import { z } from "zod";
import { anon, rpc, AppError } from "@/lib/db";
import { action, zIdem, zUuid } from "@/lib/actions";
import { getBusiness } from "@/features/site/queries";
import { clearGuestToken, clientFingerprint, readGuestToken, writeGuestToken } from "./guest";
import type { GuestState, PricedCart } from "./types";

const zToken = z.string().min(10).max(64).regex(/^[A-Za-z0-9_-]+$/);
const zItems = z.array(z.object({
  product_id: zUuid, quantity: z.number().int().min(1).max(20), modifier_ids: z.array(zUuid).max(20),
  notes: z.string().max(300).optional(), expected_unit_cents: z.number().int().min(0).optional(),
})).min(1).max(40);

async function guest(token: string) {
  const g = await readGuestToken(token);
  if (!g) throw new AppError("guest_session_invalid", "no guest cookie");
  return g;
}

export const joinTable = action(z.object({ token: zToken, code: z.string().regex(/^\d{4,8}$/).optional() }), async ({ token, code }) => {
  const r = await rpc<{ guest_token: string; table_label: string }>(anon, "public.join_table_session", [token, code ?? null, await clientFingerprint()]);
  await writeGuestToken(token, r.guest_token);
  return { table_label: r.table_label };
});

export const getGuestState = action(z.object({ token: zToken }), async ({ token }) => {
  try {
    return await rpc<GuestState>(anon, "public.guest_session_orders", [await guest(token)]);
  } catch (e) {
    if (e instanceof AppError && e.code === "guest_session_invalid") { await clearGuestToken(token); }
    throw e;
  }
});

export const priceCart = action(z.object({ items: zItems }), async ({ items }) => {
  const b = await getBusiness();
  return rpc<PricedCart>(anon, "public.price_cart", [b.id, JSON.stringify(items)]);
});

export const placeOrder = action(z.object({ token: zToken, items: zItems, notes: z.string().max(500).optional(), idempotencyKey: zIdem }),
  async ({ token, items, notes, idempotencyKey }) =>
    rpc<{ ok: true; code: string; status: string; total_cents: number; replayed?: boolean } | { ok: false; issues: PricedCart["issues"] }>(
      anon, "public.guest_place_order", [await guest(token), idempotencyKey, JSON.stringify(items), notes ?? null]));

export const requestService = action(z.object({ token: zToken, kind: z.enum(["call_waiter", "request_bill", "assistance"]) }), async ({ token, kind }) =>
  rpc<{ ok: true; already_pending: boolean }>(anon, "public.guest_service_request", [await guest(token), kind, null]));

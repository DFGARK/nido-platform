"use server";

import { z } from "zod";
import { rpc } from "@/lib/db";
import { zIdem, zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";
import { posData } from "./pos";

const zCents = z.number().int().min(0).max(100_000_000);
const zSplits = z.array(z.object({ method: z.string().regex(/^[a-z_]{2,30}$/), amount_cents: zCents.min(1), reference: z.string().max(80).optional() })).min(1).max(6);

export const loadPos = staffAction("payments.register", z.object({}), async (_i, ctx, s) => posData(ctx, s.staff.business_id));

export const openCash = staffAction("cash.manage", z.object({ registerId: zUuid, openingCents: zCents }),
  async (i, ctx) => rpc<string>(ctx, "public.pos_open_cash", [i.registerId, i.openingCents]));

export const cashMovement = staffAction("cash.manage", z.object({ sessionId: zUuid, kind: z.enum(["income", "expense", "withdrawal"]), amountCents: zCents.min(1), reason: z.string().trim().min(2).max(200) }),
  async (i, ctx) => rpc<string>(ctx, "public.pos_cash_movement", [i.sessionId, i.kind, i.amountCents, i.reason, null]));

export const closeCash = staffAction("cash.manage", z.object({ sessionId: zUuid, countedCents: zCents, notes: z.string().max(300).optional() }),
  async (i, ctx) => rpc<{ expected_cents: number; counted_cents: number; difference_cents: number }>(ctx, "public.pos_close_cash", [i.sessionId, i.countedCents, i.notes ?? null]));

export const registerPayment = staffAction("payments.register", z.object({
  tableSessionId: zUuid, splits: zSplits, tipCents: zCents, orderIds: z.array(zUuid).optional(), cashSessionId: zUuid.nullable(), idempotencyKey: zIdem,
}), async (i, ctx) => rpc<{ ok: true; paid_cents: number; remaining_due_cents: number }>(ctx, "public.pos_register_payment",
  [i.tableSessionId, JSON.stringify(i.splits), i.tipCents, i.orderIds ?? null, i.cashSessionId, i.idempotencyKey]));

export const voidPayment = staffAction("payments.void", z.object({ paymentId: zUuid, reason: z.string().trim().min(2).max(300) }),
  async (i, ctx) => { await rpc(ctx, "public.pos_void_payment", [i.paymentId, i.reason]); return true; });

export const applyDiscount = staffAction("discounts.apply", z.object({ orderId: zUuid, kind: z.enum(["percent", "fixed"]), value: z.number().positive().max(100000), reason: z.string().trim().min(2).max(300) }),
  async (i, ctx) => rpc<{ discount_cents: number }>(ctx, "public.staff_apply_discount", [i.orderId, i.kind, i.value, i.reason]));

export const counterSale = staffAction(["payments.register"], z.object({
  items: z.array(z.object({ product_id: zUuid, quantity: z.number().int().min(1).max(20), modifier_ids: z.array(zUuid).max(20), notes: z.string().max(300).optional(), expected_unit_cents: zCents.optional() })).min(1).max(40),
  splits: zSplits, tipCents: zCents, cashSessionId: zUuid.nullable(), notes: z.string().max(300).optional(), idempotencyKey: zIdem,
}), async (i, ctx, s) => rpc<{ ok: true; code: string; total_cents: number } | { ok: false; issues: { code: string; index?: number }[] }>(ctx, "public.pos_counter_sale",
  [s.staff.business_id, JSON.stringify(i.items), JSON.stringify(i.splits), i.tipCents, i.cashSessionId, i.notes ?? null, i.idempotencyKey]));

"use server";

import { z } from "zod";
import { rpc, withDb } from "@/lib/db";
import { zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";
import { activeOrders } from "./orders";

export const loadBoard = staffAction(["kitchen.operate", "orders.view"], z.object({ statuses: z.array(z.string()).optional() }),
  async ({ statuses }, ctx, s) => activeOrders(ctx, s.staff.business_id, { statuses }));

export const setItemStatus = staffAction(null, z.object({ itemId: zUuid, status: z.enum(["pending", "preparing", "ready", "delivered", "cancelled"]), reason: z.string().max(300).optional() }),
  async ({ itemId, status, reason }, ctx) => { await rpc(ctx, "public.staff_item_status", [itemId, status, reason ?? null]); return true; });

export const orderAction = staffAction(null, z.object({ orderId: zUuid, action: z.enum(["approve", "accept", "reject", "cancel", "deliver"]), reason: z.string().max(300).optional() }),
  async ({ orderId, action, reason }, ctx) => { await rpc(ctx, "public.staff_order_action", [orderId, action, reason ?? null]); return true; });

/** Marks every pending/preparing item of an order as ready (kitchen "bump"). */
export const bumpOrder = staffAction(["kitchen.operate", "orders.manage"], z.object({ itemIds: z.array(zUuid).min(1).max(60) }),
  async ({ itemIds }, ctx) => withDb(ctx, async (tx) => {
    for (const id of itemIds) await tx.query("select public.staff_item_status($1, 'ready', null)", [id]);
    return true;
  }));

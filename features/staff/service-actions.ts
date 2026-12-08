"use server";

import { z } from "zod";
import { rpc } from "@/lib/db";
import { zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";
import { activeOrders } from "./orders";
import { pendingRequests, serviceTables } from "./service";

export const loadService = staffAction(["orders.serve", "tables.operate"], z.object({}), async (_i, ctx, s) => {
  const [tables, requests, orders] = await Promise.all([
    serviceTables(ctx, s.staff.business_id), pendingRequests(ctx, s.staff.business_id),
    activeOrders(ctx, s.staff.business_id, { statuses: ["pending_acceptance", "new", "accepted", "in_preparation", "ready"] }),
  ]);
  return { tables, requests, orders };
});

export const openTable = staffAction("tables.operate", z.object({ tableId: zUuid, guests: z.number().int().min(1).max(60).optional(), withCode: z.boolean(), requireApproval: z.boolean() }),
  async (i, ctx) => rpc<{ session_id: string; access_code: string | null }>(ctx, "public.staff_open_table", [i.tableId, i.guests ?? null, i.withCode, i.requireApproval]));

export const closeTable = staffAction("tables.operate", z.object({ sessionId: zUuid, force: z.boolean().optional(), reason: z.string().max(300).optional() }),
  async (i, ctx) => { await rpc(ctx, "public.staff_close_table", [i.sessionId, i.reason ?? null, i.force ?? false]); return true; });

export const setTableStatus = staffAction("tables.operate", z.object({ tableId: zUuid, status: z.enum(["available", "needs_cleaning", "out_of_service", "reserved"]) }),
  async (i, ctx) => { await rpc(ctx, "public.staff_set_table_status", [i.tableId, i.status]); return true; });

export const resolveRequest = staffAction("orders.serve", z.object({ requestId: zUuid }),
  async (i, ctx) => { await rpc(ctx, "public.staff_resolve_request", [i.requestId]); return true; });

export const transferTable = staffAction("tables.operate", z.object({ sessionId: zUuid, targetTableId: zUuid, reason: z.string().max(300).optional() }),
  async (i, ctx) => { await rpc(ctx, "public.staff_transfer_session", [i.sessionId, i.targetTableId, i.reason ?? null]); return true; });

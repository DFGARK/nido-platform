"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query, rpc } from "@/lib/db";
import { zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";

const zLabel = z.string().trim().min(1).max(20);

export const createTable = staffAction("tables.manage", z.object({ label: zLabel, capacity: z.number().int().min(1).max(50), areaId: zUuid.nullable() }),
  async (i, ctx, s) => {
    await query(ctx, "insert into public.dining_tables(business_id, label, capacity, area_id) values ($1, $2, $3, $4)", [s.staff.business_id, i.label, i.capacity, i.areaId]);
    revalidatePath("/admin/tables"); return true;
  });

export const updateTable = staffAction("tables.manage", z.object({ id: zUuid, label: zLabel, capacity: z.number().int().min(1).max(50), areaId: zUuid.nullable(), active: z.boolean() }),
  async (i, ctx, s) => {
    await query(ctx, "update public.dining_tables set label = $3, capacity = $4, area_id = $5, active = $6 where id = $1 and business_id = $2 and kind = 'table'",
      [i.id, s.staff.business_id, i.label, i.capacity, i.areaId, i.active]);
    revalidatePath("/admin/tables"); return true;
  });

export const rotateToken = staffAction("tables.manage", z.object({ id: zUuid }), async (i, ctx) => {
  await rpc(ctx, "public.staff_rotate_table_token", [i.id]); revalidatePath("/admin/tables"); return true;
});

export const createArea = staffAction("tables.manage", z.object({ name: z.string().trim().min(1).max(40) }), async (i, ctx, s) => {
  await query(ctx, "insert into public.dining_areas(business_id, name) values ($1, jsonb_build_object($$es$$, $2::text))", [s.staff.business_id, i.name]); revalidatePath("/admin/tables"); return true;
});

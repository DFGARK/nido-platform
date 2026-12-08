"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query } from "@/lib/db";
import { staffAction } from "@/lib/staff-action";

/** Marks every notification visible to the current user as read (RLS limits it to theirs). */
export const markAllRead = staffAction(null, z.object({}), async (_i, ctx, s) => {
  await query(ctx, `insert into public.notification_reads(notification_id, user_id)
    select n.id, auth.uid() from public.notifications n where n.business_id = $1 on conflict do nothing`, [s.staff.business_id]);
  revalidatePath("/admin", "layout"); return true;
});

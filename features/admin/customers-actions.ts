"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query } from "@/lib/db";
import { zEmail, zName, zPhone, zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";

export const updateCustomer = staffAction("customers.manage", z.object({
  id: zUuid, fullName: zName, phone: z.union([z.literal(""), zPhone]), email: zEmail, adminNotes: z.string().trim().max(1000), marketingConsent: z.boolean(),
}), async (i, ctx, s) => {
  await query(ctx, `update public.customers set full_name = $3, phone = nullif($4, ''), phone_normalized = nullif(regexp_replace($4, '[^0-9+]', '', 'g'), ''),
      email = nullif($5, ''), admin_notes = nullif($6, ''), marketing_consent = $7 where id = $1 and business_id = $2`,
    [i.id, s.staff.business_id, i.fullName, i.phone, i.email ?? "", i.adminNotes, i.marketingConsent]);
  revalidatePath(`/admin/customers/${i.id}`); return true;
});

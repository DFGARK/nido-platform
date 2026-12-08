"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AppError, query, rpc, withDb } from "@/lib/db";
import { zUuid } from "@/lib/actions";
import { env } from "@/lib/env";
import { staffAction } from "@/lib/staff-action";

const zRoles = z.array(z.string().regex(/^[a-z_]{2,40}$/)).max(10);

export const setMemberRoles = staffAction("staff.manage", z.object({ id: zUuid, roles: zRoles }), async (i, ctx) => {
  await rpc(ctx, "public.staff_set_roles", [i.id, i.roles]); revalidatePath("/admin/staff"); return true;
});

export const updateMember = staffAction("staff.manage", z.object({ id: zUuid, displayName: z.string().trim().min(1).max(80), active: z.boolean(), mfaRequired: z.boolean() }),
  async (i, ctx, s) => {
    const r = await query<{ id: string }>(ctx, "update public.staff_members set display_name = $3, active = $4, mfa_required = $5 where id = $1 and business_id = $2 returning id",
      [i.id, s.staff.business_id, i.displayName, i.active, i.mfaRequired]);
    if (!r.length) throw new AppError("cannot_change_own_roles");
    revalidatePath("/admin/staff"); return true;
  });

/** Sends a Supabase invitation (server-side secret key) and links the user with the chosen roles. */
export const inviteMember = staffAction("staff.manage", z.object({ email: z.string().trim().toLowerCase().email("invalid_email").max(160), displayName: z.string().trim().min(1).max(80), roles: zRoles.min(1) }),
  async (i, ctx, s) => {
    if (env.demoMode || !env.supabaseUrl || !env.supabaseSecretKey) throw new AppError("invite_unavailable");
    const { createClient } = await import("@supabase/supabase-js");
    const admin = createClient(env.supabaseUrl, env.supabaseSecretKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await admin.auth.admin.inviteUserByEmail(i.email, { redirectTo: `${env.siteUrl}/login` });
    if (error || !data.user) { console.error("[invite]", error?.message); throw new AppError("invite_failed"); }
    await rpc(ctx, "public.staff_add_member", [s.staff.business_id, data.user.id, i.displayName, i.roles]);
    revalidatePath("/admin/staff"); return true;
  });

/** Owners edit the permissions of non-owner roles, or create custom roles. */
export const saveRole = staffAction("staff.manage", z.object({
  id: zUuid.nullable(), key: z.string().regex(/^[a-z_]{2,40}$/), name: z.string().trim().min(2).max(60), perms: z.array(z.string().regex(/^[a-z_]+\.[a-z_]+$/)).max(60),
}), async (i, ctx, s) => {
  await withDb(ctx, async (tx) => {
    let id = i.id;
    if (id) await tx.query("update public.roles set name = $3 where id = $1 and business_id = $2 and not is_owner", [id, s.staff.business_id, i.name]);
    else id = (await tx.query<{ id: string }>("insert into public.roles(business_id, key, name) values ($1, $2, $3) returning id", [s.staff.business_id, i.key, i.name])).rows[0].id;
    await tx.query("delete from public.role_permissions where role_id = $1", [id]);
    for (const p of i.perms) await tx.query("insert into public.role_permissions(role_id, permission_key) values ($1, $2)", [id, p]);
  });
  revalidatePath("/admin/staff"); return true;
});

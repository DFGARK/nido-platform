import "server-only";
import { query, type DbContext } from "@/lib/db";

export async function staffData(ctx: DbContext, b: string) {
  const [members, roles, perms] = await Promise.all([
    query<{ id: string; user_id: string; display_name: string; email: string | null; active: boolean; mfa_required: boolean; created_at: string; roles: string[] }>(ctx, `
        select sm.id, sm.user_id, sm.display_name, null as email, sm.active, sm.mfa_required, sm.created_at,
          coalesce((select array_agg(r.key order by r.key) from public.staff_roles sr join public.roles r on r.id = sr.role_id where sr.staff_member_id = sm.id), '{}') as roles
        from public.staff_members sm where sm.business_id = $1 order by sm.active desc, sm.display_name`, [b]),
    query<{ id: string; key: string; name: string; is_owner: boolean; is_system: boolean; perms: string[] }>(ctx, `
      select r.id, r.key, r.name, r.is_owner, r.is_system, coalesce((select array_agg(permission_key order by permission_key) from public.role_permissions rp where rp.role_id = r.id), '{}') as perms
      from public.roles r where r.business_id = $1 order by r.is_owner desc, r.name`, [b]),
    query<{ key: string; module: string; description: string }>(ctx, "select key, module, description from public.permissions order by module, key"),
  ]);
  return { members, roles, perms };
}

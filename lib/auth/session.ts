import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authBackend, env } from "@/lib/env";
import { rpc, query, AppError, type DbContext } from "@/lib/db";
import { unsign } from "@/lib/security/crypto";
import type { Permission, Session, StaffContext } from "./types";

export const DEMO_COOKIE = "nido_demo_session";

async function supabaseUser(): Promise<{ id: string; email: string | null } | null> {
  if (!env.supabaseUrl || !env.supabasePublishableKey) return null;
  const { createSupabaseServerClient } = await import("@/lib/supabase/server");
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  return data.user ? { id: data.user.id, email: data.user.email ?? null } : null;
}

/** Resolves the current user from a server-validated session (never from client-sent roles). */
export const getSession = cache(async (): Promise<Session | null> => {
  const backend = authBackend();
  let user: { id: string; email: string | null } | null = null;
  if (backend === "demo") {
    const jar = await cookies();
    // cookie value: "<userId>:<expiresEpochSeconds>" signed with HMAC
    const [userId, exp] = (unsign(jar.get(DEMO_COOKIE)?.value) ?? "").split(":");
    if (userId && /^[0-9a-f-]{36}$/.test(userId) && Number(exp) > Date.now() / 1000) {
      const rows = await query<{ email: string }>({ role: "service" }, "select email from auth.users where id = $1", [userId]);
      if (rows[0]) user = { id: userId, email: rows[0].email };
    }
  } else {
    user = await supabaseUser();
  }
  if (!user) return null;
  const ctx: DbContext = { role: "authenticated", userId: user.id, email: user.email };
  const memberships = await rpc<StaffContext[]>(ctx, "public.my_staff_context");
  const staff = memberships.find((m) => m.business_slug === env.businessSlug) ?? memberships[0] ?? null;
  return { userId: user.id, email: user.email, backend, staff };
});

export function dbContext(session: Session): DbContext {
  return { role: "authenticated", userId: session.userId, email: session.email };
}

export function can(session: Session | null, perm: Permission | Permission[]): boolean {
  if (!session?.staff) return false;
  const perms = Array.isArray(perm) ? perm : [perm];
  return session.staff.is_owner || perms.some((p) => session.staff!.permissions.includes(p));
}

/** For pages: redirects to login when signed out, to /admin/forbidden when lacking permission. */
export async function requireStaff(perm?: Permission | Permission[], next?: string) {
  const session = await getSession();
  if (!session) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  if (!session.staff) redirect("/login?error=no_staff");
  if (perm && !can(session, perm)) redirect("/admin/forbidden");
  return session as Session & { staff: StaffContext };
}

/** For server actions / route handlers: throws instead of redirecting. */
export async function assertStaff(perm?: Permission | Permission[]) {
  const session = await getSession();
  if (!session?.staff) throw new AppError("unauthenticated", undefined, 401);
  if (perm && !can(session, perm)) throw new AppError("forbidden", undefined, 403);
  return session as Session & { staff: StaffContext };
}

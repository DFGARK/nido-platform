"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authBackend, env } from "@/lib/env";
import { query } from "@/lib/db";
import { sign } from "@/lib/security/crypto";
import { DEMO_COOKIE } from "@/lib/auth/session";
import { DEMO_ROLES, demoEmail } from "@/lib/db/migrate";

const DEMO_TTL = 60 * 60 * 10; // 10h shift

function safeNext(next: unknown) {
  const n = typeof next === "string" ? next : "";
  return /^\/(admin|kitchen|service|reception|pos)(\/[\w\-/?=&%.]*)?$/.test(n) ? n : null;
}

const HOME: Record<string, string> = { kitchen: "/kitchen", waiter: "/service", reception: "/reception", cashier: "/pos" };

/** Demo-only: sign in as one of the fictitious demo staff users. Never available in production. */
export async function demoSignIn(formData: FormData) {
  if (authBackend() !== "demo" || env.stage === "production") throw new Error("demo sign-in disabled");
  const role = z.enum(DEMO_ROLES).parse(formData.get("role"));
  const rows = await query<{ id: string }>({ role: "service" }, "select id from auth.users where email = $1", [demoEmail(role)]);
  if (!rows[0]) redirect("/login?error=no_staff");
  const exp = Math.floor(Date.now() / 1000) + DEMO_TTL;
  (await cookies()).set(DEMO_COOKIE, sign(`${rows[0].id}:${exp}`), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DEMO_TTL,
  });
  redirect(safeNext(formData.get("next")) ?? HOME[role] ?? "/admin");
}

export async function passwordSignIn(_prev: { error?: string } | null, formData: FormData): Promise<{ error?: string }> {
  if (authBackend() !== "supabase") return { error: "unavailable" };
  const parsed = z.object({ email: z.string().email(), password: z.string().min(8).max(200) }).safeParse({
    email: formData.get("email"), password: formData.get("password"),
  });
  if (!parsed.success) return { error: "invalid_credentials" };
  const { createSupabaseServerClient } = await import("@/lib/supabase/server");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "invalid_credentials" };
  redirect(safeNext(formData.get("next")) ?? "/admin");
}

export async function signOut() {
  const jar = await cookies();
  jar.delete(DEMO_COOKIE);
  if (authBackend() === "supabase") {
    const { createSupabaseServerClient } = await import("@/lib/supabase/server");
    await (await createSupabaseServerClient()).auth.signOut();
  }
  redirect("/login");
}

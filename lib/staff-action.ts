import "server-only";
import { z } from "zod";
import { assertStaff, dbContext } from "@/lib/auth/session";
import type { Permission, Session, StaffContext } from "@/lib/auth/types";
import { AppError, type DbContext } from "@/lib/db";
import type { ActionResult } from "@/lib/actions";

type StaffSession = Session & { staff: StaffContext };

/**
 * Server action wrapper for staff: validates input, resolves the session server-side,
 * checks a coarse permission (the database re-checks every permission) and maps errors.
 */
export function staffAction<S extends z.ZodType, T>(perm: Permission | Permission[] | null, schema: S,
  fn: (input: z.infer<S>, ctx: DbContext, session: StaffSession) => Promise<T>) {
  return async (raw: unknown): Promise<ActionResult<T>> => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const i of parsed.error.issues) fields[i.path.join(".")] = i.message;
      return { ok: false, error: "invalid_input", fields };
    }
    try {
      const session = await assertStaff(perm ?? undefined);
      return { ok: true, data: await fn(parsed.data, dbContext(session), session) };
    } catch (e) {
      if (e instanceof AppError) return { ok: false, error: e.code, detail: e.detail };
      if (e && typeof e === "object" && "digest" in e) throw e;
      console.error("[staff action] unexpected", e);
      return { ok: false, error: "unexpected_error" };
    }
  };
}

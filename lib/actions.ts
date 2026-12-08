import "server-only";
import { z } from "zod";
import { AppError } from "@/lib/db";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string; detail?: string; fields?: Record<string, string> };

/** Wraps a server action: validates input with Zod and maps errors to stable codes. */
export function action<S extends z.ZodType, T>(schema: S, fn: (input: z.infer<S>) => Promise<T>) {
  return async (raw: unknown): Promise<ActionResult<T>> => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const i of parsed.error.issues) fields[i.path.join(".")] = i.message;
      return { ok: false, error: "invalid_input", fields };
    }
    try {
      return { ok: true, data: await fn(parsed.data) };
    } catch (e) {
      if (e instanceof AppError) return { ok: false, error: e.code, detail: e.detail };
      if (e && typeof e === "object" && "digest" in e) throw e; // let Next redirects/notFound pass through
      console.error("[action] unexpected", e);
      return { ok: false, error: "unexpected_error" };
    }
  };
}

export const zUuid = z.string().uuid();
export const zIdem = z.string().min(16).max(100).regex(/^[A-Za-z0-9_-]+$/);
export const zPhone = z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, "invalid_phone");
export const zName = z.string().trim().min(2, "invalid_name").max(120);
export const zEmail = z.union([z.literal(""), z.string().trim().email("invalid_email").max(160)]).optional();

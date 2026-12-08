import "server-only";
import path from "node:path";
import { env, dataBackend } from "@/lib/env";
import { createPgDriver, createPgliteDriver } from "./drivers";
import { migrate, seedDemo } from "./migrate";
import { toAppError } from "./errors";
import type { DbContext, Driver, Queryable, Row } from "./types";

export type { DbContext, Queryable, Row };
export { AppError } from "./errors";

type G = typeof globalThis & { __nidoDriver?: Promise<Driver> };
const g = globalThis as G;

async function init(): Promise<Driver> {
  if (dataBackend() === "postgres") {
    const d = await createPgDriver(env.databaseUrl!);
    // Local/test Postgres can be auto-migrated with the shim; Supabase is migrated with its CLI.
    if (process.env.NIDO_AUTO_MIGRATE === "shim") {
      await migrate(d, { shim: true });
      if (env.demoMode) await seedDemo(d);
    }
    return d;
  }
  if (!env.demoMode) {
    throw new Error("No DATABASE_URL configured. Set DATABASE_URL, or run locally with NEXT_PUBLIC_DEMO_MODE=true (default when NIDO_ENV is local).");
  }
  const d = await createPgliteDriver(path.resolve(/*turbopackIgnore: true*/ process.cwd(), env.pgliteDir));
  await migrate(d, { shim: true });
  await seedDemo(d);
  return d;
}

export function getDriver(): Promise<Driver> {
  if (!g.__nidoDriver) {
    g.__nidoDriver = init().catch((e) => {
      g.__nidoDriver = undefined;
      throw e;
    });
  }
  return g.__nidoDriver;
}

/**
 * Runs fn in a transaction impersonating the given role so that RLS and
 * function-level permission checks apply exactly as they would through
 * Supabase's API. Claims come from the server-side session, never from the client.
 */
export async function withDb<T>(ctx: DbContext, fn: (tx: Queryable) => Promise<T>): Promise<T> {
  const driver = await getDriver();
  try {
    return await driver.transaction(async (tx) => {
      if (ctx.role !== "service") {
        const claims =
          ctx.role === "authenticated" ? { sub: ctx.userId, role: "authenticated", email: ctx.email ?? null } : { role: "anon" };
        await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
        await tx.query(ctx.role === "authenticated" ? "set local role authenticated" : "set local role anon");
      }
      return fn(tx);
    });
  } catch (e) {
    throw toAppError(e);
  }
}

/** Calls a SQL function returning a single value (usually jsonb). */
export async function rpc<T = unknown>(ctx: DbContext, fn: string, args: unknown[] = []): Promise<T> {
  if (!/^[a-z_]+\.[a-z_]+$|^[a-z_]+$/.test(fn)) throw new Error("invalid function name");
  const placeholders = args.map((_, i) => `$${i + 1}`).join(", ");
  return withDb(ctx, async (tx) => {
    const r = await tx.query<{ v: T }>(`select ${fn}(${placeholders}) as v`, args);
    return r.rows[0]?.v as T;
  });
}

export async function query<T = Row>(ctx: DbContext, sql: string, params: unknown[] = []): Promise<T[]> {
  return withDb(ctx, async (tx) => (await tx.query<T>(sql, params)).rows);
}

export const anon: DbContext = { role: "anon" };

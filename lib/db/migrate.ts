import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { Driver } from "./types";

export const DEMO_ROLES = ["owner", "admin", "kitchen", "waiter", "cashier", "reception", "editor"] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];
export const demoEmail = (role: DemoRole) => `${role}@demo.nido.local`;

function sqlDir(...p: string[]) {
  return path.join(process.cwd(), "supabase", ...p);
}

/**
 * Applies the Supabase shim (local only) and every migration not yet applied.
 * Used for PGlite and local/test Postgres. Real Supabase projects are migrated
 * with the Supabase CLI (see docs/deployment.md), never with the shim.
 */
export async function migrate(driver: Driver, opts: { shim: boolean }) {
  await driver.exec(`create schema if not exists nido_meta;
    create table if not exists nido_meta.migrations(name text primary key, applied_at timestamptz not null default now());`);
  const applied = new Set(
    await driver.transaction(async (tx) => (await tx.query<{ name: string }>("select name from nido_meta.migrations")).rows.map((r) => r.name)),
  );
  const files: string[] = [];
  if (opts.shim) files.push("local/00_supabase_shim.sql");
  for (const f of fs.readdirSync(sqlDir("migrations")).filter((f) => f.endsWith(".sql")).sort()) files.push(`migrations/${f}`);
  let count = 0;
  for (const f of files) {
    if (applied.has(f)) continue;
    const sql = fs.readFileSync(sqlDir(f), "utf8");
    await driver.exec(sql);
    await driver.transaction((tx) => tx.query("insert into nido_meta.migrations(name) values ($1)", [f]));
    count++;
  }
  return count;
}

/** Loads the demo seed (only into an empty database). Returns the business id. */
export async function seedDemo(driver: Driver): Promise<string | null> {
  const exists = await driver.transaction(async (tx) => (await tx.query<{ n: number }>("select count(*)::int as n from public.businesses")).rows[0].n);
  if (exists > 0) return null;
  await driver.exec(fs.readFileSync(sqlDir("seed", "demo.sql"), "utf8"));
  return driver.transaction(async (tx) => {
    const users: Record<string, string> = {};
    for (const role of DEMO_ROLES) {
      const r = await tx.query<{ id: string }>(
        `insert into auth.users(email, raw_user_meta_data) values ($1, $2)
         on conflict (email) do update set email = excluded.email returning id`,
        [demoEmail(role), JSON.stringify({ demo: true, role })],
      );
      users[role] = r.rows[0].id;
    }
    const res = await tx.query<{ id: string }>("select demo.seed($1::jsonb) as id", [JSON.stringify(users)]);
    return res.rows[0].id;
  });
}

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createPgDriver, createPgliteDriver } from "@/lib/db/drivers";
import { DEMO_ROLES, demoEmail, migrate, seedDemo, type DemoRole } from "@/lib/db/migrate";
import type { DbContext, Driver, Queryable } from "@/lib/db/types";

export interface TestDb {
  driver: Driver;
  businessId: string;
  users: Record<DemoRole, string>;
  cleanup: () => Promise<void>;
}

async function finish(driver: Driver, cleanup: () => Promise<void>): Promise<TestDb> {
  await migrate(driver, { shim: true });
  const businessId = await seedDemo(driver);
  if (!businessId) throw new Error("seed did not run on a fresh database");
  const rows = await driver.transaction(async (tx) =>
    (await tx.query<{ id: string; email: string }>("select id, email from auth.users")).rows,
  );
  const users = {} as Record<DemoRole, string>;
  for (const role of DEMO_ROLES) users[role] = rows.find((r) => r.email === demoEmail(role))!.id;
  return { driver, businessId, users, cleanup };
}

/** Fresh PGlite database with every migration and the demo seed. */
export async function pgliteDb(): Promise<TestDb> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nido-test-"));
  const driver = await createPgliteDriver(dir);
  return finish(driver, async () => {
    await driver.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

/** Fresh database on a real PostgreSQL server (TEST_DATABASE_URL points at an admin database). */
export async function postgresDb(adminUrl: string): Promise<TestDb> {
  const name = `nido_test_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const admin = await createPgDriver(adminUrl);
  await admin.exec(`create database ${name}`);
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const driver = await createPgDriver(url.toString());
  return finish(driver, async () => {
    await driver.close();
    await admin.exec(`drop database if exists ${name} with (force)`).catch(() => {});
    await admin.close();
  });
}

/** Same impersonation as lib/db withDb: RLS and permission checks apply. */
export function as<T>(driver: Driver, ctx: DbContext, fn: (tx: Queryable) => Promise<T>): Promise<T> {
  return driver.transaction(async (tx) => {
    if (ctx.role !== "service") {
      const claims = ctx.role === "authenticated" ? { sub: ctx.userId, role: "authenticated" } : { role: "anon" };
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
      await tx.query(ctx.role === "authenticated" ? "set local role authenticated" : "set local role anon");
    }
    return fn(tx);
  });
}

export const anon: DbContext = { role: "anon" };
export const service: DbContext = { role: "service" };
export const user = (id: string): DbContext => ({ role: "authenticated", userId: id });

/** Resolves with the error (code + message) a promise rejects with, or fails if it resolves. */
export async function pgError(p: Promise<unknown>): Promise<{ code?: string; message: string }> {
  try {
    await p;
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { code: err.code, message: err.message ?? String(e) };
  }
  throw new Error("expected the query to fail, but it succeeded");
}

export const idem = () => `test-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/** A future playroom slot with free spots (demo hours), as booking_day_slots reports it. */
export async function freePlayroomSlot(t: TestDb, minRemaining = 1): Promise<{ start: string; remaining: number }> {
  for (let d = 2; d <= 8; d++) {
    const day = await as(t.driver, service, async (tx) =>
      (await tx.query<{ d: string }>("select ((now() at time zone 'America/Guatemala')::date + $1::int)::text as d", [d])).rows[0].d);
    const res = await as(t.driver, anon, async (tx) => (await tx.query<{ v: { slots: { start: string; status: string; remaining: number }[] } | null }>(
      "select public.booking_day_slots($1, 'playroom_visit', $2::date, 60) as v", [t.businessId, day])).rows[0].v);
    const slot = res?.slots.find((s) => s.status !== "past" && s.remaining >= minRemaining && ["available", "limited"].includes(s.status));
    if (slot) return { start: slot.start, remaining: slot.remaining };
  }
  throw new Error("no free playroom slot in the next days");
}

/** Shrinks the playroom so exactly `left` child spots remain at a slot that currently has `remaining`. */
export async function leaveSpots(t: TestDb, remaining: number, left: number) {
  await as(t.driver, service, (tx) => tx.query(
    "update public.bookable_resources set capacity_children = capacity_children - $2::int + $3::int where business_id = $1 and key = 'playroom'",
    [t.businessId, remaining, left]));
}

export const reserveSql = `select public.create_reservation($1, 'playroom_visit', $2::timestamptz, 60, $3::int, 1,
  jsonb_build_object('name', 'Prueba demo', 'phone', $4::text), null, true, $5, 'web', false) as v`;

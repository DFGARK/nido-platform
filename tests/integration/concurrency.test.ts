/**
 * Real concurrency on PostgreSQL (separate connections in parallel). PGlite runs on a single
 * connection, so these tests need a server:
 *   TEST_DATABASE_URL=postgresql://postgres@localhost:5433/postgres?host=/tmp/pg pnpm test
 * Each run creates and drops its own temporary database.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anon, as, freePlayroomSlot, idem, leaveSpots, postgresDb, reserveSql, service, type TestDb } from "../helpers/db";

const url = process.env.TEST_DATABASE_URL;
let db: TestDb;

describe.skipIf(!url)("concurrency on PostgreSQL", () => {
  beforeAll(async () => {
    process.env.DATABASE_POOL_MAX = "20";
    db = await postgresDb(url!);
  });
  afterAll(async () => {
    await db?.cleanup();
  });

  const attempt = (start: string, i: number, key = idem()) =>
    as(db.driver, anon, async (tx) => (await tx.query<{ v: { reservation_id: string } }>(reserveSql,
      [db.businessId, start, 1, `+502 5551 ${String(2000 + i)}`, key])).rows[0].v);

  it("only one of many simultaneous requests gets the last spot", async () => {
    const slot = await freePlayroomSlot(db);
    await leaveSpots(db, slot.remaining, 1);
    const results = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => attempt(slot.start, i)));
    const ok = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(rejected.every((r) => (r.reason as Error).message === "capacity_exceeded")).toBe(true);
    const booked = await as(db.driver, service, async (tx) => (await tx.query<{ n: number }>(
      `select coalesce(sum(children), 0)::int as n from public.reservations
        where business_id = $1 and start_at = $2 and status in ('pending','confirmed')`, [db.businessId, slot.start])).rows[0].n);
    const cap = await as(db.driver, service, async (tx) => (await tx.query<{ n: number }>(
      "select capacity_children as n from public.bookable_resources where business_id = $1 and key = 'playroom'", [db.businessId])).rows[0].n);
    expect(booked).toBeLessThanOrEqual(cap);
    await leaveSpots(db, 0, slot.remaining);
  });

  it("a double submit with the same idempotency key creates a single reservation", async () => {
    const slot = await freePlayroomSlot(db);
    const key = idem();
    const [a, b] = await Promise.all([attempt(slot.start, 50, key), attempt(slot.start, 50, key)]);
    expect(a.reservation_id).toBe(b.reservation_id);
    const n = await as(db.driver, service, async (tx) => (await tx.query<{ n: number }>(
      "select count(*)::int as n from public.reservations where idempotency_key = $1", [key])).rows[0].n);
    expect(n).toBe(1);
  });
});

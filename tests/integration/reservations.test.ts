import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anon, as, freePlayroomSlot, idem, leaveSpots, pgError, pgliteDb, reserveSql, service, user, type TestDb } from "../helpers/db";

let db: TestDb;
let phoneN = 0;
const phone = () => `+502 5550 ${String(1000 + phoneN++).padStart(4, "0")}`;

beforeAll(async () => {
  db = await pgliteDb();
});
afterAll(async () => {
  await db?.cleanup();
});

const reserve = (start: string, children: number, key = idem()) =>
  as(db.driver, anon, async (tx) => (await tx.query<{ v: Record<string, unknown> }>(reserveSql, [db.businessId, start, children, phone(), key])).rows[0].v);

describe("reservations without overbooking", () => {
  it("accepts up to the remaining spots and rejects the next one", async () => {
    const slot = await freePlayroomSlot(db);
    await leaveSpots(db, slot.remaining, 3);
    expect((await reserve(slot.start, 2)).status).toBe("pending");
    expect((await reserve(slot.start, 1)).status).toBe("pending");
    const e = await pgError(reserve(slot.start, 1));
    expect(e.message).toBe("capacity_exceeded");
    await leaveSpots(db, 0, slot.remaining); // restore the original capacity
  });

  it("a pending hold counts against capacity; cancelling frees the spot", async () => {
    const slot = await freePlayroomSlot(db);
    await leaveSpots(db, slot.remaining, 1);
    const r = await reserve(slot.start, 1);
    expect((await pgError(reserve(slot.start, 1))).message).toBe("capacity_exceeded");
    await as(db.driver, user(db.users.reception), (tx) =>
      tx.query("select public.staff_reservation_transition($1, 'cancelled', 'Prueba')", [r.reservation_id]));
    expect((await reserve(slot.start, 1)).status).toBe("pending");
    await leaveSpots(db, 0, slot.remaining);
  });

  it("expired holds stop counting and can be swept", async () => {
    const slot = await freePlayroomSlot(db);
    await leaveSpots(db, slot.remaining, 1);
    const r = await reserve(slot.start, 1);
    expect((await pgError(reserve(slot.start, 1))).message).toBe("capacity_exceeded");
    await as(db.driver, service, (tx) => tx.query("update public.reservations set hold_expires_at = now() - interval '1 minute' where id = $1", [r.reservation_id]));
    expect((await reserve(slot.start, 1)).status).toBe("pending");
    const n = await as(db.driver, service, async (tx) => (await tx.query<{ n: number }>("select public.expire_reservation_holds() as n")).rows[0].n);
    expect(n).toBeGreaterThanOrEqual(1);
    const st = await as(db.driver, service, async (tx) => (await tx.query<{ status: string }>("select status from public.reservations where id = $1", [r.reservation_id])).rows[0].status);
    expect(st).toBe("expired");
    expect((await pgError(as(db.driver, anon, (tx) => tx.query("select public.expire_reservation_holds()")))).code).toBe("42501");
    await leaveSpots(db, 0, slot.remaining);
  });

  it("a staff block closes the slot to the public", async () => {
    const slot = await freePlayroomSlot(db);
    const resource = await as(db.driver, service, async (tx) =>
      (await tx.query<{ id: string }>("select id from public.bookable_resources where business_id = $1 and key = 'playroom'", [db.businessId])).rows[0].id);
    const end = new Date(Date.parse(slot.start) + 60 * 60_000).toISOString();
    await as(db.driver, user(db.users.owner), (tx) =>
      tx.query("select public.staff_create_block($1, $2, $3, $4, 'maintenance', null, 'Prueba')", [db.businessId, resource, slot.start, end]));
    expect((await pgError(reserve(slot.start, 1))).message).toBe("slot_blocked");
  });

  it("validates contact, policies and party size on the server", async () => {
    const slot = await freePlayroomSlot(db);
    const bad = (contact: object, accept = true, children = 1) => pgError(as(db.driver, anon, (tx) => tx.query(
      `select public.create_reservation($1, 'playroom_visit', $2, 60, $3, 1, $4::jsonb, null, $5, $6)`,
      [db.businessId, slot.start, children, JSON.stringify(contact), accept, idem()])));
    expect((await bad({ name: "A", phone: phone() })).message).toBe("invalid_name");
    expect((await bad({ name: "Prueba", phone: "abc" })).message).toBe("invalid_phone");
    expect((await bad({ name: "Prueba", phone: phone() }, false)).message).toBe("policies_not_accepted");
    expect((await bad({ name: "Prueba", phone: phone() }, true, 99)).message).toBe("invalid_children");
  });

  it("rejects past dates and closed hours", async () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    expect((await pgError(reserve(past, 1))).message).toBe("date_in_past");
    const slot = await freePlayroomSlot(db);
    const night = new Date(Date.parse(slot.start)); // 03:00 local = 09:00 UTC on the same day
    night.setUTCHours(9, 0, 0, 0);
    expect((await pgError(reserve(night.toISOString(), 1))).message).toBe("outside_opening_hours");
  });

  it("public status lookup needs the matching phone", async () => {
    const slot = await freePlayroomSlot(db);
    const p = phone();
    const r = await as(db.driver, anon, async (tx) => (await tx.query<{ v: { code: string } }>(reserveSql, [db.businessId, slot.start, 1, p, idem()])).rows[0].v);
    const lookup = (ph: string) => as(db.driver, anon, async (tx) =>
      (await tx.query<{ v: unknown }>("select public.reservation_public_status($1, $2, $3) as v", [db.businessId, r.code, ph])).rows[0].v);
    expect(await lookup(p)).toMatchObject({ code: r.code });
    expect(await lookup("+502 5999 9999")).toBeNull();
  });
});

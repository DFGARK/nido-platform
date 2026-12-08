import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anon, as, idem, pgError, pgliteDb, service, user, type TestDb } from "../helpers/db";

let db: TestDb;
let day: string;
const q = async <T>(ctx: Parameters<typeof as>[1], sql: string, params: unknown[] = []) =>
  as(db.driver, ctx, async (tx) => (await tx.query<{ v: T }>(sql, params)).rows[0]?.v as T);

beforeAll(async () => {
  db = await pgliteDb();
  day = await q<string>(service, "select ((now() at time zone 'America/Guatemala')::date + 20)::text as v");
});
afterAll(async () => {
  await db?.cleanup();
});

let n = 0;
const inquiry = (start = "15:00") =>
  q<{ inquiry_id: string; code: string }>(anon,
    `select public.create_event_inquiry($1, null, $2::date, $3::time, 10, 8, '[]'::jsonb, null, null,
       jsonb_build_object('name', 'Familia demo', 'phone', $4::text), true, $5) as v`,
    [db.businessId, day, start, `+502 5552 ${3000 + n++}`, idem()]);
const move = (id: string, to: string, reason: string | null = null) =>
  q(user(db.users.owner), "select public.staff_event_transition($1, $2, $3) as v", [id, to, reason]);

describe("birthdays and events", () => {
  it("a public inquiry is a request, never a confirmed booking", async () => {
    const r = await inquiry();
    const st = await q<string>(service, "select status as v from public.event_inquiries where id = $1", [r.inquiry_id]);
    expect(st).toBe("received");
    expect(await q<number>(service, "select count(*)::int as v from public.availability_blocks where event_booking_id = $1", [r.inquiry_id])).toBe(0);
  });

  it("confirming blocks the space and a second overlapping event is detected as a conflict", async () => {
    const a = await inquiry("15:00");
    const b = await inquiry("16:00");
    await move(a.inquiry_id, "quote_sent");
    await move(a.inquiry_id, "confirmed");
    expect(await q<number>(service, "select count(*)::int as v from public.availability_blocks where event_booking_id = $1", [a.inquiry_id])).toBeGreaterThan(0);
    await move(b.inquiry_id, "quote_sent");
    expect((await pgError(move(b.inquiry_id, "confirmed"))).message).toBe("event_conflict");

    // cancelling needs a reason, releases the block, and then the other event can be confirmed
    expect((await pgError(move(a.inquiry_id, "cancelled"))).message).toBe("reason_required");
    await move(a.inquiry_id, "cancelled", "La familia canceló");
    expect(await q<number>(service, "select count(*)::int as v from public.availability_blocks where event_booking_id = $1", [a.inquiry_id])).toBe(0);
    await move(b.inquiry_id, "confirmed");
  });

  it("rejects invalid status jumps", async () => {
    const c = await inquiry("10:00");
    expect((await pgError(move(c.inquiry_id, "done"))).message).toBe("invalid_transition");
  });

  it("deposits and refunds keep the paid total consistent", async () => {
    const c = await inquiry("11:00");
    const pay = (kind: string, cents: number, note: string | null = null, who = db.users.owner) =>
      q<{ paid_cents: number }>(user(who), "select public.staff_event_payment($1, $2, $3, 'transfer', null, $4) as v", [c.inquiry_id, kind, cents, note]);
    expect((await pay("deposit", 50000)).paid_cents).toBe(50000);
    expect((await pgError(pay("refund", 60000, "Prueba"))).message).toBe("refund_exceeds_paid");
    expect((await pgError(pay("refund", 1000))).message).toBe("reason_required");
    expect((await pgError(pay("deposit", 1000, null, db.users.kitchen))).code).toBe("42501");
    expect((await pay("refund", 10000, "Cambio de paquete")).paid_cents).toBe(40000);
    const e = await pgError(as(db.driver, service, (tx) => tx.query("delete from public.event_payments where inquiry_id = $1", [c.inquiry_id])));
    expect(e.message).toContain("append_only_table");
  });

  it("anonymous visitors cannot read inquiries or change their status", async () => {
    const c = await inquiry("12:00");
    const e = await pgError(q(anon, "select public.staff_event_transition($1, 'in_review') as v", [c.inquiry_id]));
    expect(e.code).toBe("42501");
    const rows = await as(db.driver, anon, async (tx) => (await tx.query("select id from public.event_inquiries")).rows).catch((err) => err.code);
    expect(rows === "42501" || (Array.isArray(rows) && rows.length === 0)).toBe(true);
  });
});

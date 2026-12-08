/**
 * Security tests on a real PostgreSQL (PGlite) with every migration and the demo seed.
 * Each query runs as anon or as a demo staff user, exactly like the app does (lib/db withDb).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Queryable } from "@/lib/db/types";
import { anon, as, idem, pgError, pgliteDb, service, user, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await pgliteDb();
});
afterAll(async () => {
  await db?.cleanup();
});

/** Rows visible to the context, or "denied" when the table is not granted at all. */
async function visible(ctx: Parameters<typeof as>[1], table: string): Promise<number | "denied"> {
  try {
    return await as(db.driver, ctx, async (tx) => (await tx.query<{ n: number }>(`select count(*)::int as n from public.${table}`)).rows[0].n);
  } catch (e) {
    if ((e as { code?: string }).code === "42501") return "denied";
    throw e;
  }
}
const count = async (sql: string, params: unknown[] = []) =>
  as(db.driver, service, async (tx) => (await tx.query<{ n: number }>(sql, params)).rows[0].n);

describe("anonymous visitors", () => {
  it.each(["customers", "orders", "order_items", "payments", "audit_logs", "reservations", "staff_members", "event_inquiries", "cash_sessions", "notifications"])(
    "cannot read %s",
    async (table) => {
      const v = await visible(anon, table);
      expect(v === "denied" || v === 0).toBe(true);
    },
  );

  it("the seed does have private data to protect (sanity)", async () => {
    expect(await count("select count(*)::int as n from public.customers")).toBeGreaterThan(0);
    expect(await count("select count(*)::int as n from public.reservations")).toBeGreaterThan(0);
  });

  it("can read the public menu", async () => {
    const v = await visible(anon, "menu_products");
    expect(typeof v === "number" && v > 0).toBe(true);
  });

  it("cannot read draft website content, only published", async () => {
    const e = await pgError(as(db.driver, anon, (tx) => tx.query("select draft from public.site_sections")));
    expect(e.code).toBe("42501");
    const rows = await as(db.driver, anon, async (tx) =>
      (await tx.query<{ published: unknown; visible: boolean }>("select published, visible from public.site_sections")).rows);
    expect(rows.every((r) => r.published !== null && r.visible)).toBe(true);
  });

  it("cannot call staff or report functions", async () => {
    for (const sql of [
      "select public.report_summary($1, current_date - 7, current_date)",
      "select public.staff_create_block($1, null, now() + interval '1 day', now() + interval '2 days', 'manual', null, null)",
    ]) {
      const e = await pgError(as(db.driver, anon, (tx) => tx.query(sql, [db.businessId])));
      expect(["42501", "42883"]).toContain(e.code);
    }
  });

  it("cannot confirm a reservation directly or use a staff source", async () => {
    const e = await pgError(as(db.driver, anon, (tx) => tx.query(
      `select public.create_reservation($1, 'playroom_visit', now() + interval '3 days', 60, 1, 1,
        '{"name":"Prueba","phone":"+502 5555 0101"}'::jsonb, null, true, $2, 'phone', true)`, [db.businessId, idem()])));
    expect(e.code).toBe("42501");
  });
});

describe("staff roles", () => {
  it("kitchen cannot see payments, customers or the audit log", async () => {
    const k = user(db.users.kitchen);
    expect(await visible(k, "payments")).toBe(0);
    expect(await visible(k, "customers")).toBe(0);
    expect(await visible(k, "audit_logs")).toBe(0);
  });

  it("cashier sees payments; owner sees the audit log", async () => {
    expect(await count("select count(*)::int as n from public.payments")).toBeGreaterThan(0);
    expect(await visible(user(db.users.cashier), "payments")).toBeGreaterThan(0);
    await as(db.driver, user(db.users.owner), (tx) => tx.query("select public.report_summary($1, current_date - 1, current_date)", [db.businessId]));
    expect(await visible(user(db.users.owner), "audit_logs")).toBeGreaterThan(0);
  });

  it("waiter cannot read reports nor export them", async () => {
    const w = user(db.users.waiter);
    for (const fn of ["report_summary", "report_payments", "report_order_lines"]) {
      const e = await pgError(as(db.driver, w, (tx) => tx.query(`select public.${fn}($1, current_date - 7, current_date)`, [db.businessId])));
      expect(e.code).toBe("42501");
    }
  });

  it("kitchen cannot open tables, editor cannot change settings, waiter cannot manage staff", async () => {
    const table = await as(db.driver, service, async (tx) => (await tx.query<{ id: string }>("select id from public.dining_tables limit 1")).rows[0].id);
    expect((await pgError(as(db.driver, user(db.users.kitchen), (tx) => tx.query("select public.staff_open_table($1)", [table])))).code).toBe("42501");
    expect((await pgError(as(db.driver, user(db.users.editor), (tx) =>
      tx.query("select public.set_business_setting($1, 'contact', '{}'::jsonb)", [db.businessId])))).code).toBe("42501");
    expect((await pgError(as(db.driver, user(db.users.waiter), (tx) =>
      tx.query("select public.staff_add_member($1, $2, 'X', array['admin'])", [db.businessId, db.users.waiter])))).code).toBe("42501");
  });

  it("content editor can read drafts but not payments", async () => {
    const ed = user(db.users.editor);
    await as(db.driver, ed, (tx) => tx.query("select draft from public.site_sections"));
    expect(await visible(ed, "payments")).toBe(0);
  });
});

describe("append-only records", () => {
  it("audit logs cannot be updated or deleted, not even by the service role", async () => {
    const e1 = await pgError(as(db.driver, service, (tx) => tx.query("update public.audit_logs set action = 'tampered'")));
    expect(e1.message).toContain("append_only_table");
    const e2 = await pgError(as(db.driver, service, (tx) => tx.query("delete from public.audit_logs")));
    expect(e2.message).toContain("append_only_table");
  });

  it("payments cannot be deleted or have their amount changed", async () => {
    const e1 = await pgError(as(db.driver, service, (tx) => tx.query("delete from public.payments")));
    expect(e1.message).toContain("append_only_table");
    const e2 = await pgError(as(db.driver, service, (tx) => tx.query("update public.payments set amount_cents = amount_cents + 1")));
    expect(e2.message).toContain("payments_immutable");
  });
});

describe("QR ordering", () => {
  async function openGuest(): Promise<{ token: string; product: { id: string; price: number } }> {
    const t = await as(db.driver, service, async (tx) => (await tx.query<{ id: string; public_token: string }>(
      `select id, public_token from public.dining_tables t where t.active and t.business_id = $1 and t.service_status <> 'out_of_service'
         and not exists (select 1 from public.table_sessions s where s.table_id = t.id and s.status = 'open') limit 1`, [db.businessId])).rows[0]);
    await as(db.driver, user(db.users.waiter), (tx) => tx.query("select public.staff_open_table($1)", [t.id]));
    const token = await as(db.driver, anon, async (tx) =>
      (await tx.query<{ v: { guest_token: string } }>("select public.join_table_session($1) as v", [t.public_token])).rows[0].v.guest_token);
    const product = await as(db.driver, service, async (tx) => (await tx.query<{ id: string; price: number }>(
      `select p.id, p.price_cents as price from public.menu_products p where p.business_id = $1 and app.product_orderable(p.id)
         and not exists (select 1 from public.product_modifier_groups pmg join public.modifier_groups g on g.id = pmg.group_id
                         where pmg.product_id = p.id and g.min_select > 0)
       order by p.price_cents desc limit 1`, [db.businessId])).rows[0]);
    return { token, product };
  }
  const place = (tx: Queryable, token: string, key: string, items: unknown) =>
    tx.query<{ v: Record<string, unknown> }>("select public.guest_place_order($1, $2, $3::jsonb) as v", [token, key, JSON.stringify(items)]);

  it("computes prices on the server and ignores client-sent totals", async () => {
    const { token, product } = await openGuest();
    const r = await as(db.driver, anon, (tx) => place(tx, token, idem(), [{ product_id: product.id, quantity: 2, unit_cents: 1, total_cents: 1 }]));
    expect(r.rows[0].v.ok).toBe(true);
    expect(r.rows[0].v.total_cents).toBe(product.price * 2);
  });

  it("rejects a cart whose expected price no longer matches", async () => {
    const { token, product } = await openGuest();
    const r = await as(db.driver, anon, (tx) => place(tx, token, idem(), [{ product_id: product.id, quantity: 1, expected_unit_cents: 1 }]));
    expect(r.rows[0].v.ok).toBe(false);
    expect(JSON.stringify(r.rows[0].v.issues)).toContain("price_changed");
  });

  it("is idempotent: a double submit creates one order", async () => {
    const { token, product } = await openGuest();
    const key = idem();
    const a = await as(db.driver, anon, (tx) => place(tx, token, key, [{ product_id: product.id, quantity: 1 }]));
    const b = await as(db.driver, anon, (tx) => place(tx, token, key, [{ product_id: product.id, quantity: 1 }]));
    expect(b.rows[0].v.order_id).toBe(a.rows[0].v.order_id);
    expect(b.rows[0].v.replayed).toBe(true);
  });

  it("rejects an invalid guest token and an unknown table", async () => {
    const e = await pgError(as(db.driver, anon, (tx) => place(tx, "not-a-real-token-xxxxxxxx", idem(), [{ product_id: crypto.randomUUID(), quantity: 1 }])));
    expect(e.message).toContain("guest_session_invalid");
    const e2 = await pgError(as(db.driver, anon, (tx) => tx.query("select public.join_table_session('nope-nope-nope-nope-nope')")));
    expect(e2.message).toContain("table_not_found");
  });

  it("guests cannot read other tables' orders directly", async () => {
    expect(["denied", 0]).toContain(await visible(anon, "orders"));
  });
});

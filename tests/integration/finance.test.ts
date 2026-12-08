import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, idem, pgError, pgliteDb, service, user, type TestDb } from "../helpers/db";

let db: TestDb;
let sessionId: string;
let orderId: string;
let total: number;
let cashSession: string;

const q = async <T>(ctx: Parameters<typeof as>[1], sql: string, params: unknown[] = []) =>
  as(db.driver, ctx, async (tx) => (await tx.query<{ v: T }>(sql, params)).rows[0]?.v as T);

beforeAll(async () => {
  db = await pgliteDb();
  const owner = user(db.users.owner);
  const table = await q<string>(service, `select t.id as v from public.dining_tables t where t.business_id = $1 and t.active
    and t.service_status <> 'out_of_service' and not exists (select 1 from public.table_sessions s where s.table_id = t.id and s.status = 'open') limit 1`, [db.businessId]);
  sessionId = (await q<{ session_id: string }>(owner, "select public.staff_open_table($1) as v", [table])).session_id;
  const product = await q<string>(service, `select p.id as v from public.menu_products p where p.business_id = $1 and app.product_orderable(p.id)
    and not exists (select 1 from public.product_modifier_groups pmg join public.modifier_groups g on g.id = pmg.group_id where pmg.product_id = p.id and g.min_select > 0)
    order by p.price_cents desc limit 1`, [db.businessId]);
  const order = await q<{ order_id: string; total_cents: number }>(user(db.users.waiter),
    "select public.staff_create_order($1, $2, $3::jsonb) as v", [sessionId, idem(), JSON.stringify([{ product_id: product, quantity: 3 }])]);
  orderId = order.order_id;
  total = order.total_cents;
  const register = await q<string>(service, "select id as v from public.cash_registers where business_id = $1 limit 1", [db.businessId]);
  await as(db.driver, service, (tx) => tx.query("update public.cash_sessions set status = 'closed', closed_at = now() where register_id = $1 and status = 'open'", [register]));
  cashSession = await q<string>(user(db.users.cashier), "select public.pos_open_cash($1, 50000) as v", [register]);
});
afterAll(async () => {
  await db?.cleanup();
});

const pay = (splits: object[], key = idem(), tip = 0) =>
  q<{ paid_cents: number; remaining_due_cents: number; replayed?: boolean }>(user(db.users.cashier),
    "select public.pos_register_payment($1, $2::jsonb, $3, null, $4, $5) as v", [sessionId, JSON.stringify(splits), tip, cashSession, key]);
const orderState = () => q<{ paid_cents: number; payment_status: string }>(service,
  "select jsonb_build_object('paid_cents', paid_cents, 'payment_status', payment_status) as v from public.orders where id = $1", [orderId]);

describe("payments and cash", () => {
  it("rejects paying more than what is due", async () => {
    expect((await pgError(pay([{ method: "card", amount_cents: total + 1 }]))).message).toBe("overpayment");
  });

  it("accepts a partial mixed payment and is idempotent", async () => {
    const key = idem();
    const half = Math.floor(total / 2);
    const r = await pay([{ method: "cash", amount_cents: 1000 }, { method: "card", amount_cents: half - 1000 }], key);
    expect(r.paid_cents).toBe(half);
    expect(r.remaining_due_cents).toBe(total - half);
    const again = await pay([{ method: "cash", amount_cents: 1000 }, { method: "card", amount_cents: half - 1000 }], key);
    expect(again.replayed).toBe(true);
    expect(await orderState()).toEqual({ paid_cents: half, payment_status: "partial" });
  });

  it("completes the account and marks the order paid", async () => {
    const s = await orderState();
    const r = await pay([{ method: "transfer", amount_cents: total - s.paid_cents, reference: "TRF-DEMO" }]);
    expect(r.remaining_due_cents).toBe(0);
    expect((await orderState()).payment_status).toBe("paid");
  });

  it("refunds need permission, a reason and cannot exceed what was paid", async () => {
    expect((await pgError(q(user(db.users.waiter), "select public.pos_refund($1, 100, 'card', null, 'x') as v", [orderId]))).code).toBe("42501");
    const owner = user(db.users.owner);
    expect((await pgError(q(owner, "select public.pos_refund($1, $2, 'card', null, 'Prueba') as v", [orderId, total + 1]))).message).toBe("invalid_amount");
    expect((await pgError(q(owner, "select public.pos_refund($1, 100, 'card', null, '  ') as v", [orderId]))).message).toBe("reason_required");
    await q(owner, "select public.pos_refund($1, 500, 'card', null, 'Producto equivocado') as v", [orderId]);
    expect((await orderState()).paid_cents).toBe(total - 500);
  });

  it("voids need a reason and reverse the cash movement", async () => {
    const owner = user(db.users.owner);
    const cashPay = await q<string>(service, "select id as v from public.payments where cash_session_id = $1 and method_key = 'cash' limit 1", [cashSession]);
    expect((await pgError(q(owner, "select public.pos_void_payment($1, '') as v", [cashPay]))).message).toBe("reason_required");
    await q(owner, "select public.pos_void_payment($1, 'Cobro duplicado') as v", [cashPay]);
    expect((await pgError(q(owner, "select public.pos_void_payment($1, 'otra vez') as v", [cashPay]))).message).toBe("already_voided");
  });

  it("cash close computes the expected amount and requires a note for differences", async () => {
    const cashier = user(db.users.cashier);
    // opening 500.00 + cash sale 10.00 - voided 10.00 = 500.00
    expect((await pgError(q(cashier, "select public.pos_close_cash($1, 49000) as v", [cashSession]))).message).toBe("reason_required");
    const r = await q<{ expected_cents: number; difference_cents: number }>(cashier, "select public.pos_close_cash($1, 50000) as v", [cashSession]);
    expect(r).toMatchObject({ expected_cents: 50000, difference_cents: 0 });
  });
});

describe("inventory", () => {
  it("rejects a waste larger than the stock and requires reasons for adjustments", async () => {
    const item = await q<{ id: string; quantity: number }>(service,
      "select jsonb_build_object('id', id, 'quantity', quantity) as v from public.inventory_items where business_id = $1 and not allow_negative limit 1", [db.businessId]);
    const owner = user(db.users.owner);
    expect((await pgError(q(owner, "select public.staff_inventory_movement($1, null, 'waste', $2, 'Caducado') as v", [item.id, item.quantity + 1000]))).message).toBe("insufficient_stock");
    expect((await pgError(q(owner, "select public.staff_inventory_movement($1, null, 'adjustment', 1, '') as v", [item.id]))).message).toBe("reason_required");
    expect((await pgError(q(user(db.users.kitchen), "select public.staff_inventory_movement($1, null, 'purchase', 1, null) as v", [item.id]))).code).toBe("42501");
    await q(owner, "select public.staff_inventory_movement($1, null, 'purchase', 5, null) as v", [item.id]);
    const after = await q<number>(service, "select quantity::float8 as v from public.inventory_items where id = $1", [item.id]);
    expect(after).toBeCloseTo(Number(item.quantity) + 5);
  });
});

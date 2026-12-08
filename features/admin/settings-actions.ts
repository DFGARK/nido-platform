"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query, rpc, withDb } from "@/lib/db";
import { zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";
import { i18n } from "@/lib/text/slug";

const zI = z.object({ es: z.string().trim().max(1500), en: z.string().trim().max(1500) });
const io = (v: { es: string; en: string }) => (v.es ? i18n(v.es, v.en) : undefined);
const url = z.string().trim().max(300).regex(/^$|^https:\/\/\S+$/, "invalid_link");
const zTime = z.string().regex(/^\d{2}:\d{2}$/);

/** Each settings key has its own schema; nothing unvalidated is written. */
const SCHEMAS = {
  business: z.object({ name: z.string().trim().min(2).max(120), tagline: zI }).transform((v) => ({ name: v.name, tagline: io(v.tagline) })),
  contact: z.object({ address: z.string().trim().max(300), maps_url: url, whatsapp: z.string().trim().max(20).regex(/^$|^\+?[0-9 ()-]{7,20}$/, "invalid_phone"),
    phone: z.string().trim().max(20).regex(/^$|^\+?[0-9 ()-]{7,20}$/, "invalid_phone"), email: z.union([z.literal(""), z.string().trim().email("invalid_email").max(160)]) })
    .transform((v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x || null]))),
  social: z.object({ instagram: url, facebook: url, tiktok: url }).transform((v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x || null]))),
  playroom_info: z.object({ ages: zI, accompaniment: zI, food_policy: zI, rules: z.array(zI).max(20) })
    .transform((v) => ({ ages: io(v.ages), accompaniment: io(v.accompaniment), food_policy: io(v.food_policy), rules: v.rules.filter((r) => r.es).map((r) => i18n(r.es, r.en)) })),
  policies: z.object({ cancellation: zI, booking_terms: zI }).transform((v) => ({ cancellation: io(v.cancellation), booking_terms: io(v.booking_terms) })),
  menu_notice: z.object({ allergy_notice: zI }).transform((v) => ({ allergy_notice: io(v.allergy_notice) })),
  ordering: z.object({ qr_mode: z.enum(["session", "open"]), require_acceptance: z.boolean(), max_orders_per_10min: z.number().int().min(1).max(50) }),
  finance: z.object({ max_discount_percent: z.number().int().min(0).max(100), prices_include_tax: z.boolean() }),
  inventory: z.object({ deduct_on: z.enum(["accepted", "ready", "delivered"]) }),
} as const;
type Key = keyof typeof SCHEMAS;

export const saveSetting = staffAction("settings.manage", z.object({ key: z.enum(Object.keys(SCHEMAS) as [Key, ...Key[]]), value: z.unknown() }), async (i, ctx, s) => {
  const parsed = SCHEMAS[i.key].safeParse(i.value);
  if (!parsed.success) throw Object.assign(new Error(parsed.error.issues[0]?.message ?? "invalid_input"), { code: "22023" });
  await rpc(ctx, "public.set_business_setting", [s.staff.business_id, i.key, JSON.stringify(parsed.data)]);
  revalidatePath("/", "layout"); return true;
});

export const setFlag = staffAction("settings.manage", z.object({ key: z.string().regex(/^[a-z_]{2,40}$/), enabled: z.boolean() }), async (i, ctx, s) => {
  await rpc(ctx, "public.set_feature_flag", [s.staff.business_id, i.key, i.enabled]);
  revalidatePath("/", "layout"); return true;
});

export const saveHours = staffAction("settings.manage", z.object({
  rows: z.array(z.object({ weekday: z.number().int().min(0).max(6), open: zTime, close: zTime }).refine((r) => r.open < r.close, { message: "window_order" })).max(28),
}), async (i, ctx, s) => {
  await withDb(ctx, async (tx) => {
    await tx.query("delete from public.business_hours where business_id = $1 and resource_id is null", [s.staff.business_id]);
    for (const r of i.rows) await tx.query("insert into public.business_hours(business_id, weekday, open_time, close_time) values ($1, $2, $3, $4)", [s.staff.business_id, r.weekday, r.open, r.close]);
  });
  revalidatePath("/", "layout"); return true;
});

export const addSpecialHours = staffAction("reservations.manage", z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), closed: z.boolean(), open: zTime.nullable(), close: zTime.nullable(), note: zI, resourceId: zUuid.nullable(),
}).refine((r) => r.closed || (r.open && r.close && r.open < r.close), { message: "window_order" }), async (i, ctx, s) => {
  await query(ctx, "insert into public.special_hours(business_id, resource_id, day, closed, open_time, close_time, note) values ($1,$2,$3,$4,$5,$6,$7)",
    [s.staff.business_id, i.resourceId, i.day, i.closed, i.closed ? null : i.open, i.closed ? null : i.close, JSON.stringify(io(i.note) ?? {})]);
  revalidatePath("/", "layout"); return true;
});
export const deleteSpecialHours = staffAction("reservations.manage", z.object({ id: zUuid }), async (i, ctx, s) => {
  await query(ctx, "delete from public.special_hours where id = $1 and business_id = $2", [i.id, s.staff.business_id]);
  revalidatePath("/", "layout"); return true;
});

export const saveCapacity = staffAction("settings.manage", z.object({
  id: zUuid, children: z.number().int().min(0).max(500).nullable(), adults: z.number().int().min(0).max(500).nullable(), total: z.number().int().min(0).max(1000).nullable(),
  hard: z.number().int().min(0).max(1000).nullable(), showExact: z.boolean(),
}).refine((c) => c.hard === null || c.total === null || c.hard >= c.total, { message: "hard_below_total", path: ["hard"] }), async (i, ctx, s) => {
  await query(ctx, `update public.bookable_resources set capacity_children = $3, capacity_adults = $4, capacity_total = $5, hard_max_total = $6, show_exact_spots = $7
    where id = $1 and business_id = $2`, [i.id, s.staff.business_id, i.children, i.adults, i.total, i.hard, i.showExact]);
  revalidatePath("/", "layout"); return true;
});

export const saveBookingType = staffAction("settings.manage", z.object({
  id: zUuid, durations: z.array(z.number().int().min(15).max(720)).min(1).max(8), slotInterval: z.number().int().min(5).max(240), hold: z.number().int().min(5).max(2880),
  leadTime: z.number().int().min(0).max(10080), maxDays: z.number().int().min(1).max(365), maxChildren: z.number().int().min(1).max(200), isPublic: z.boolean(), active: z.boolean(),
}), async (i, ctx, s) => {
  await query(ctx, `update public.booking_types set durations_minutes = $3, slot_interval_minutes = $4, hold_minutes = $5, lead_time_minutes = $6, max_days_ahead = $7,
    max_children = $8, public = $9, active = $10 where id = $1 and business_id = $2`,
    [i.id, s.staff.business_id, i.durations, i.slotInterval, i.hold, i.leadTime, i.maxDays, i.maxChildren, i.isPublic, i.active]);
  revalidatePath("/", "layout"); return true;
});

export const saveRate = staffAction("settings.manage", z.object({ id: zUuid, amountCents: z.number().int().min(0).max(99_999_999), active: z.boolean() }), async (i, ctx) => {
  // is_demo is cleared once a real amount is saved by staff
  await query(ctx, "update public.booking_rates set amount_cents = $2, active = $3, is_demo = false where id = $1", [i.id, i.amountCents, i.active]);
  revalidatePath("/", "layout"); return true;
});

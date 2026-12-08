"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query, rpc } from "@/lib/db";
import { zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";
import { i18n, slugify } from "@/lib/text/slug";

const zText = (max: number) => z.string().trim().max(max);
const zName = z.string().trim().min(1).max(120);
const zCents = z.number().int().min(0).max(99_999_999);
const desc = (es: string, en: string) => JSON.stringify(es.trim() ? i18n(es, en) : {});
const refreshInquiry = (id: string) => { revalidatePath(`/admin/events/${id}`); revalidatePath("/admin/events"); };

export const eventTransition = staffAction("events.manage", z.object({
  id: zUuid, to: z.enum(["in_review", "quote_sent", "awaiting_deposit", "confirmed", "in_preparation", "done", "cancelled"]), reason: z.string().trim().max(300).optional(),
}), async (i, ctx) => {
  await rpc(ctx, "public.staff_event_transition", [i.id, i.to, i.reason || null]);
  refreshInquiry(i.id); return true;
});

export const updateInquiry = staffAction("events.manage", z.object({
  id: zUuid, quotedTotalCents: zCents.nullable(), depositCents: zCents.nullable(), internalNotes: zText(4000), assignedStaffId: zUuid.nullable(),
}), async (i, ctx, s) => {
  await query(ctx, `update public.event_inquiries set quoted_total_cents = $3, deposit_required_cents = $4, internal_notes = nullif($5, ''), assigned_staff_id = $6
    where id = $1 and business_id = $2`, [i.id, s.staff.business_id, i.quotedTotalCents, i.depositCents, i.internalNotes, i.assignedStaffId]);
  refreshInquiry(i.id); return true;
});

export const eventPayment = staffAction(["events.manage"], z.object({
  id: zUuid, kind: z.enum(["deposit", "balance", "refund"]), amountCents: z.number().int().min(1).max(99_999_999),
  method: z.string().regex(/^[a-z_]{2,30}$/), reference: zText(80), note: zText(300),
}), async (i, ctx) => {
  const r = await rpc<{ ok: true; paid_cents: number }>(ctx, "public.staff_event_payment", [i.id, i.kind, i.amountCents, i.method, i.reference || null, i.note || null]);
  refreshInquiry(i.id); return r;
});

export const addTask = staffAction("events.manage", z.object({ id: zUuid, title: z.string().trim().min(2).max(200), due: z.string().datetime({ offset: true }).nullable() }),
  async (i, ctx) => {
    await query(ctx, "insert into public.event_tasks(inquiry_id, title, due_at) values ($1, $2, $3)", [i.id, i.title, i.due]);
    refreshInquiry(i.id); return true;
  });

export const toggleTask = staffAction("events.manage", z.object({ inquiryId: zUuid, taskId: zUuid, done: z.boolean() }), async (i, ctx) => {
  await query(ctx, "update public.event_tasks set done = $3 where id = $1 and inquiry_id = $2", [i.taskId, i.inquiryId, i.done]);
  refreshInquiry(i.inquiryId); return true;
});

// ---- Packages & extras -------------------------------------------------------

export const savePackage = staffAction("events.manage", z.object({
  id: zUuid.nullable(), nameEs: zName, nameEn: zText(120), descEs: zText(800), descEn: zText(800), slug: zText(60),
  basePriceCents: zCents.nullable(), depositBps: z.number().int().min(0).max(10000).nullable(), durationMinutes: z.number().int().min(30).max(720),
  childrenIncluded: z.number().int().min(0).max(500).nullable(), adultsIncluded: z.number().int().min(0).max(500).nullable(),
  extraChildCents: zCents.nullable(), extraAdultCents: zCents.nullable(),
  includes: z.array(z.object({ es: z.string().trim().min(1).max(160), en: zText(160) })).max(30),
  restrictionsEs: zText(600), restrictionsEn: zText(600),
  blocks: z.array(z.string().regex(/^[a-z_]{2,30}$/)).max(10), sortOrder: z.number().int().min(0).max(9999), status: z.enum(["draft", "published", "archived"]),
}), async (i, ctx, s) => {
  const vals = [s.staff.business_id, slugify(i.slug || i.nameEs) || "paquete", JSON.stringify(i18n(i.nameEs, i.nameEn)), desc(i.descEs, i.descEn),
    i.basePriceCents, i.depositBps, i.durationMinutes, i.childrenIncluded, i.adultsIncluded, i.extraChildCents, i.extraAdultCents,
    JSON.stringify(i.includes.map((x) => i18n(x.es, x.en))), desc(i.restrictionsEs, i.restrictionsEn), i.blocks.length ? "custom" : "party_room", i.blocks, i.sortOrder, i.status,
    (i.childrenIncluded ?? 0) + (i.adultsIncluded ?? 0) || null];
  if (i.id) await query(ctx, `update public.event_packages set slug = $2, name = $3, description = $4, base_price_cents = $5, deposit_bps = $6, duration_minutes = $7,
      children_included = $8, adults_included = $9, extra_child_cents = $10, extra_adult_cents = $11, includes = $12, restrictions = $13, blocks_scope = $14,
      blocks_resource_keys = $15, sort_order = $16, status = $17, guests_included = $18 where id = $19 and business_id = $1`, [...vals, i.id]);
  else await query(ctx, `insert into public.event_packages(business_id, slug, name, description, base_price_cents, deposit_bps, duration_minutes, children_included,
      adults_included, extra_child_cents, extra_adult_cents, includes, restrictions, blocks_scope, blocks_resource_keys, sort_order, status, guests_included)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`, vals);
  revalidatePath("/admin/events/packages"); revalidatePath("/[locale]/birthdays", "page"); return true;
});

export const saveExtra = staffAction("events.manage", z.object({
  id: zUuid.nullable(), nameEs: zName, nameEn: zText(120), descEs: zText(400), descEn: zText(400), priceCents: zCents.nullable(),
  pricing: z.enum(["flat", "per_child", "per_guest"]), active: z.boolean(), sortOrder: z.number().int().min(0).max(9999),
}), async (i, ctx, s) => {
  const vals = [s.staff.business_id, JSON.stringify(i18n(i.nameEs, i.nameEn)), desc(i.descEs, i.descEn), i.priceCents, i.pricing, i.active, i.sortOrder];
  if (i.id) await query(ctx, `update public.event_extras set name = $2, description = $3, price_cents = $4, pricing = $5, active = $6, sort_order = $7
      where id = $8 and business_id = $1`, [...vals, i.id]);
  else await query(ctx, "insert into public.event_extras(business_id, name, description, price_cents, pricing, active, sort_order) values ($1,$2,$3,$4,$5,$6,$7)", vals);
  revalidatePath("/admin/events/packages"); revalidatePath("/[locale]/birthdays", "page"); return true;
});

// ---- Workshops (public events) -----------------------------------------------

export const saveWorkshop = staffAction("events.manage", z.object({
  id: zUuid.nullable(), titleEs: zName, titleEn: zText(120), descEs: zText(1200), descEn: zText(1200), slug: zText(80),
  start: z.string().datetime({ offset: true }), end: z.string().datetime({ offset: true }), priceCents: zCents.nullable(),
  capacity: z.number().int().min(1).max(1000).nullable(), status: z.enum(["draft", "published", "cancelled"]), blocksPlayroom: z.boolean(),
}).refine((w) => w.start < w.end, { message: "end_before_start", path: ["end"] }), async (i, ctx, s) => {
  const vals = [s.staff.business_id, slugify(i.slug || i.titleEs, 80) || "taller", JSON.stringify(i18n(i.titleEs, i.titleEn)), desc(i.descEs, i.descEn),
    i.start, i.end, i.priceCents, i.capacity, i.status, i.blocksPlayroom];
  if (i.id) await query(ctx, `update public.public_events set slug = $2, title = $3, description = $4, starts_at = $5, ends_at = $6, price_cents = $7, capacity = $8,
      status = $9, blocks_playroom = $10 where id = $11 and business_id = $1`, [...vals, i.id]);
  else await query(ctx, `insert into public.public_events(business_id, slug, title, description, starts_at, ends_at, price_cents, capacity, status, blocks_playroom)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, vals);
  revalidatePath("/admin/events/workshops"); revalidatePath("/[locale]/events", "page"); return true;
});

export const setRegistrationStatus = staffAction("events.manage", z.object({ id: zUuid, status: z.enum(["pending", "confirmed", "cancelled", "attended"]) }),
  async (i, ctx) => {
    await query(ctx, "update public.event_registrations set status = $2 where id = $1", [i.id, i.status]);
    revalidatePath("/admin/events/workshops"); return true;
  });

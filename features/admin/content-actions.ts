"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query, rpc } from "@/lib/db";
import { zUuid } from "@/lib/actions";
import { staffAction } from "@/lib/staff-action";
import { i18n } from "@/lib/text/slug";

const zI = (max: number, required = true) => z.object({ es: required ? z.string().trim().min(1).max(max) : z.string().trim().max(max), en: z.string().trim().max(max) });
const j = (v: { es: string; en: string }) => JSON.stringify(v.es.trim() ? i18n(v.es, v.en) : {});
const refresh = () => { revalidatePath("/admin/content"); revalidatePath("/", "layout"); };

export const saveSectionDraft = staffAction("content.manage", z.object({
  id: zUuid, fields: z.record(z.string().regex(/^[a-z_]{2,30}$/), zI(4000, false)).refine((r) => Object.keys(r).length <= 20), visible: z.boolean(),
}), async (i, ctx, s) => {
  const draft = Object.fromEntries(Object.entries(i.fields).filter(([, v]) => v.es.trim()).map(([k, v]) => [k, i18n(v.es, v.en)]));
  await query(ctx, "update public.site_sections set draft = $3, visible = $4, updated_by = auth.uid() where id = $1 and business_id = $2",
    [i.id, s.staff.business_id, JSON.stringify(draft), i.visible]);
  refresh(); return true;
});
export const publishSection = staffAction("content.manage", z.object({ id: zUuid, publish: z.boolean() }), async (i, ctx) => {
  await rpc(ctx, i.publish ? "public.cms_publish_section" : "public.cms_unpublish_section", [i.id]); refresh(); return true;
});
export const restoreRevision = staffAction("content.manage", z.object({ id: z.number().int().positive() }), async (i, ctx) => {
  await rpc(ctx, "public.cms_restore_revision", [i.id]); refresh(); return true;
});

export const saveFaq = staffAction("content.manage", z.object({
  id: zUuid.nullable(), category: z.enum(["playroom", "reservations", "cafe", "birthdays", "safety", "payments", "cancellations"]),
  question: zI(300), answer: zI(2000), status: z.enum(["draft", "published"]), sortOrder: z.number().int().min(0).max(9999),
}), async (i, ctx, s) => {
  const v = [s.staff.business_id, i.category, j(i.question), j(i.answer), i.status, i.sortOrder];
  if (i.id) await query(ctx, "update public.faqs set category = $2, question = $3, answer = $4, status = $5, sort_order = $6, updated_at = now() where id = $7 and business_id = $1", [...v, i.id]);
  else await query(ctx, "insert into public.faqs(business_id, category, question, answer, status, sort_order) values ($1,$2,$3,$4,$5,$6)", v);
  refresh(); return true;
});
export const deleteFaq = staffAction("content.manage", z.object({ id: zUuid }), async (i, ctx, s) => {
  await query(ctx, "delete from public.faqs where id = $1 and business_id = $2", [i.id, s.staff.business_id]); refresh(); return true;
});

export const saveTestimonial = staffAction("content.manage", z.object({
  id: zUuid.nullable(), author: z.string().trim().min(1).max(60), body: zI(1000), source: z.string().trim().max(60), consent: z.boolean(),
  status: z.enum(["pending", "published", "hidden"]), sortOrder: z.number().int().min(0).max(9999),
}).refine((t) => t.status !== "published" || t.consent, { message: "consent_required", path: ["consent"] }), async (i, ctx, s) => {
  const v = [s.staff.business_id, i.author, j(i.body), i.source || null, i.consent, i.status, i.sortOrder];
  if (i.id) await query(ctx, "update public.testimonials set author_display = $2, body = $3, source = $4, consent_confirmed = $5, status = $6, sort_order = $7 where id = $8 and business_id = $1", [...v, i.id]);
  else await query(ctx, "insert into public.testimonials(business_id, author_display, body, source, consent_confirmed, status, sort_order) values ($1,$2,$3,$4,$5,$6,$7)", v);
  refresh(); return true;
});

export const saveBanner = staffAction("content.manage", z.object({
  id: zUuid.nullable(), title: zI(120), body: zI(300, false), link: z.string().trim().max(300).regex(/^$|^(\/[a-z0-9/_-]*|https:\/\/\S+)$/, "invalid_link"),
  startsAt: z.string().datetime({ offset: true }).nullable(), endsAt: z.string().datetime({ offset: true }).nullable(), status: z.enum(["draft", "published"]),
}), async (i, ctx, s) => {
  const v = [s.staff.business_id, j(i.title), j(i.body), i.link || null, i.startsAt, i.endsAt, i.status];
  if (i.id) await query(ctx, "update public.promotional_banners set title = $2, body = $3, link = $4, starts_at = $5, ends_at = $6, status = $7 where id = $8 and business_id = $1", [...v, i.id]);
  else await query(ctx, "insert into public.promotional_banners(business_id, title, body, link, starts_at, ends_at, status) values ($1,$2,$3,$4,$5,$6,$7)", v);
  refresh(); return true;
});

export const updateGalleryItem = staffAction("content.manage", z.object({ id: zUuid, visible: z.boolean(), minorsConsent: z.boolean(), caption: zI(200, false) }),
  async (i, ctx, s) => {
    await query(ctx, "update public.gallery_items set visible = $3, minors_consent = $4, caption = $5 where id = $1 and business_id = $2",
      [i.id, s.staff.business_id, i.visible, i.minorsConsent, j(i.caption)]);
    refresh(); return true;
  });

export const setMessageStatus = staffAction("content.manage", z.object({ id: zUuid, status: z.enum(["new", "read", "archived"]) }), async (i, ctx, s) => {
  await query(ctx, "update public.contact_messages set status = $3 where id = $1 and business_id = $2", [i.id, s.staff.business_id, i.status]);
  revalidatePath("/admin/content"); return true;
});

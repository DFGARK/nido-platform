import "server-only";
import { query, type DbContext } from "@/lib/db";

export type I18n = { es?: string; en?: string };
export interface SectionRow { id: string; page: string; key: string; sort_order: number; visible: boolean; draft: Record<string, I18n>; published: Record<string, I18n> | null; published_at: string | null; updated_at: string; dirty: boolean;
  revisions: { id: number; action: string; created_at: string; actor: string | null }[] }
export interface FaqRow { id: string; category: string; question: I18n; answer: I18n; status: string; sort_order: number; is_demo: boolean }
export interface TestimonialRow { id: string; author_display: string; body: I18n; source: string | null; consent_confirmed: boolean; status: string; sort_order: number }
export interface BannerRow { id: string; title: I18n; body: I18n; link: string | null; starts_at: string | null; ends_at: string | null; status: string; is_demo: boolean }
export interface GalleryRow { id: string; url: string | null; category: string; caption: I18n; visible: boolean; minors_consent: boolean; sort_order: number }
export interface MessageRow { id: string; name: string; phone: string | null; email: string | null; message: string; status: string; created_at: string }

export interface ContentData { sections?: SectionRow[]; faqs?: FaqRow[]; testimonials?: TestimonialRow[]; banners?: BannerRow[]; gallery?: GalleryRow[]; messages?: MessageRow[] }

export async function contentData(ctx: DbContext, b: string, tab: string): Promise<ContentData> {
  switch (tab) {
    case "faqs": return { faqs: await query<FaqRow>(ctx, "select id, category, question, answer, status, sort_order, is_demo from public.faqs where business_id = $1 order by category, sort_order", [b]) };
    case "testimonials": return { testimonials: await query<TestimonialRow>(ctx, "select id, author_display, body, source, consent_confirmed, status, sort_order from public.testimonials where business_id = $1 order by status, sort_order", [b]) };
    case "banners": return { banners: await query<BannerRow>(ctx, "select id, title, body, link, starts_at, ends_at, status, is_demo from public.promotional_banners where business_id = $1 order by status desc, starts_at desc nulls last", [b]) };
    case "gallery": return { gallery: await query<GalleryRow>(ctx, `select g.id, m.url, g.category, g.caption, g.visible, g.minors_consent, g.sort_order
        from public.gallery_items g left join public.media_assets m on m.id = g.media_id where g.business_id = $1 order by g.category, g.sort_order`, [b]) };
    case "messages": return { messages: await query<MessageRow>(ctx, "select id, name, phone, email, message, status, created_at from public.contact_messages where business_id = $1 order by status = 'archived', created_at desc limit 200", [b]) };
    default: return { sections: await query<SectionRow>(ctx, `select s.id, s.page, s.key, s.sort_order, s.visible, s.draft, s.published, s.published_at, s.updated_at,
        (s.published is distinct from s.draft) as dirty,
        coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'action', r.action, 'created_at', r.created_at, 'actor', p.full_name) order by r.created_at desc)
          from (select * from public.content_revisions where section_id = s.id order by created_at desc limit 8) r left join public.profiles p on p.id = r.created_by), '[]') as revisions
      from public.site_sections s where s.business_id = $1 order by s.page, s.sort_order`, [b]) };
  }
}

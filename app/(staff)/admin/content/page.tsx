import { BannersManager, FaqsManager, GalleryManager, MessagesList, SectionsEditor, TestimonialsManager } from "@/components/staff/ContentManagers";
import { SubNav } from "@/components/staff/SubNav";
import { PageHeader } from "@/components/staff/ui";
import { contentData } from "@/features/admin/content";
import { dbContext, requireStaff } from "@/lib/auth/session";

export const metadata = { title: "Sitio web" };
const TABS = [["sections", "Textos de páginas"], ["faqs", "Preguntas frecuentes"], ["testimonials", "Testimonios"], ["gallery", "Galería"], ["banners", "Avisos"], ["messages", "Mensajes"]] as const;

export default async function ContentPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStaff("content.manage", "/admin/content");
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "sections";
  const d = await contentData(dbContext(s), s.staff.business_id, tab);
  return (
    <>
      <PageHeader title="Sitio web" subtitle="Edita en borrador y publica cuando esté listo. Nada inventado: usa solo información real y verificada del negocio." />
      <SubNav items={TABS.map(([k, l]) => ({ href: k === "sections" ? "/admin/content" : `/admin/content?tab=${k}`, label: l }))} current={tab === "sections" ? "/admin/content" : `/admin/content?tab=${tab}`} />
      {d.sections && <SectionsEditor sections={d.sections} />}
      {d.faqs && <FaqsManager faqs={d.faqs} />}
      {d.testimonials && <TestimonialsManager rows={d.testimonials} />}
      {d.gallery && <GalleryManager rows={d.gallery} />}
      {d.banners && <BannersManager rows={d.banners} />}
      {d.messages && <MessagesList rows={d.messages} />}
    </>
  );
}

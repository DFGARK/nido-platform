import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { DemoBanner } from "@/components/layout/DemoBanner";
import { RevealOnScroll } from "@/components/shared/RevealOnScroll";
import { getBusiness, getBusinessHours, getFlags, getPublicSettings } from "@/features/site/queries";
import { env } from "@/lib/env";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [business, settings, hours, flags] = await Promise.all([getBusiness(), getPublicSettings(), getBusinessHours(), getFlags()]);
  const showEvents = !!flags.workshops;
  return (
    <>
      {(business.is_demo || env.demoMode) && <DemoBanner />}
      <SiteHeader showEvents={showEvents} />
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter settings={settings} hours={hours} showEvents={showEvents} />
      <RevealOnScroll />
    </>
  );
}

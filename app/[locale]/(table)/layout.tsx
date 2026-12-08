import { DemoBanner } from "@/components/layout/DemoBanner";
import { getBusiness } from "@/features/site/queries";
import { env } from "@/lib/env";

export default async function TableLayout({ children }: { children: React.ReactNode }) {
  const business = await getBusiness();
  return (
    <>
      {(business.is_demo || env.demoMode) && <DemoBanner />}
      <main id="main" className="flex-1">{children}</main>
    </>
  );
}

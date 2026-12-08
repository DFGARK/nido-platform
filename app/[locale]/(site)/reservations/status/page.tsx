import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { StatusLookup } from "@/components/booking/StatusLookup";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/reservations/status">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "booking" });
  return { title: t("statusTitle"), alternates: alternates(locale, "/reservations/status"), robots: { index: false } };
}

export default async function ReservationStatusPage({ params }: PageProps<"/[locale]/reservations/status">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("booking");
  return (
    <section className="paper">
      <div className="mx-auto max-w-xl px-5 pb-20 pt-10">
        <h1 className="font-display text-4xl">{t("statusTitle")}</h1>
        <div className="mt-8 rounded-3xl border border-line bg-surface p-6 shadow-soft sm:p-8">
          <StatusLookup />
        </div>
      </div>
    </section>
  );
}

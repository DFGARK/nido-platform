import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { BookingWizard } from "@/components/booking/BookingWizard";
import { Sprig } from "@/components/branding/Ornaments";
import { getFlags, getPublicSettings } from "@/features/site/queries";
import { getBookingTypes } from "@/features/reservations/queries";
import { tx } from "@/lib/i18n/text";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/reservations">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("reservationsTitle"), description: t("reservationsDescription"), alternates: alternates(locale, "/reservations") };
}

export default async function ReservationsPage({ params }: PageProps<"/[locale]/reservations">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const loc = locale as "es" | "en";
  const t = await getTranslations("booking");
  const [settings, flags, types] = await Promise.all([getPublicSettings(), getFlags(), getBookingTypes()]);

  return (
    <section className="paper relative overflow-hidden">
      <Sprig className="absolute -left-6 top-24 hidden h-40 w-40 text-sage/40 lg:block" />
      <div className="relative mx-auto max-w-3xl px-5 pb-20 pt-10 lg:px-8">
        <header className="mb-8 animate-rise">
          <h1 className="font-display text-4xl sm:text-5xl">{t("title")}</h1>
          <p className="mt-3 max-w-xl text-lg text-muted">{t("subtitle")}</p>
        </header>
        <BookingWizard
            types={types}
            whatsapp={settings.contact.whatsapp ?? null}
            cancellationPolicy={tx(settings.policies.cancellation, loc)}
            bookingTerms={tx(settings.policies.booking_terms, loc)}
            enabled={flags.reservations !== false}
          />
        <p className="mt-6 text-center text-sm">
          <Link href="/reservations/status" className="font-medium text-forest underline underline-offset-4">{t("checkStatus")}</Link>
        </p>
      </div>
    </section>
  );
}

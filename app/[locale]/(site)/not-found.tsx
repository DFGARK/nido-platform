import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buttonClass } from "@/components/ui/Button";
import { NidoMark } from "@/components/branding/Logo";

export default async function NotFound() {
  const t = await getTranslations("errors");
  const tn = await getTranslations("nav");
  return (
    <section className="paper flex min-h-[60vh] items-center">
      <div className="mx-auto max-w-lg px-5 py-20 text-center">
        <NidoMark className="mx-auto h-20 w-20" />
        <h1 className="font-display mt-6 text-4xl">{t("notFoundTitle")}</h1>
        <p className="mt-3 text-muted">{t("notFoundBody")}</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/" className={buttonClass("primary")}>{t("goHome")}</Link>
          <Link href="/menu" className={buttonClass("secondary")}>{tn("menu")}</Link>
        </div>
      </div>
    </section>
  );
}

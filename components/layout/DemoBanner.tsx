import { getTranslations } from "next-intl/server";

export async function DemoBanner() {
  const t = await getTranslations("demo");
  return (
    <div role="note" className="relative z-50 bg-[#2f2a24] px-4 py-1.5 text-center text-[0.75rem] text-honey">
      <span className="mr-2 rounded border border-honey/50 px-1.5 py-px font-semibold uppercase tracking-wider">{t("badge")}</span>
      {t("banner")}
    </div>
  );
}

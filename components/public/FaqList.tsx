import { getTranslations } from "next-intl/server";
import type { Faq } from "@/features/site/queries";
import { tx } from "@/lib/i18n/text";
import { DemoTag } from "@/components/ui/Badge";

export async function FaqList({ faqs, locale, showCategory }: { faqs: Faq[]; locale: string; showCategory?: boolean }) {
  const tc = await getTranslations("faqCategory");
  const td = await getTranslations("demo");
  return (
    <div className="divide-y divide-line border-y border-line">
      {faqs.map((f) => (
        <details key={f.id} className="group py-1">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-left text-lg font-medium [&::-webkit-details-marker]:hidden">
            <span>
              {showCategory && <span className="mr-2 text-xs uppercase tracking-wider text-muted">{tc(f.category)}</span>}
              {tx(f.question, locale)}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line-strong text-coffee transition-transform duration-300 group-open:rotate-45" aria-hidden="true">+</span>
          </summary>
          <div className="pb-5 pr-12 text-muted">
            <p>{tx(f.answer, locale)}</p>
            {f.is_demo && <DemoTag label={td("dataLabel")} className="mt-2" />}
          </div>
        </details>
      ))}
    </div>
  );
}

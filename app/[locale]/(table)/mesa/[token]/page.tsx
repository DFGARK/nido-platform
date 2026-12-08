import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { TableApp } from "@/components/table/TableApp";
import { getCatalog } from "@/features/catalog/queries";
import { getPublicSettings } from "@/features/site/queries";
import { readGuestToken } from "@/features/table/guest";
import type { GuestState, TableInfo } from "@/features/table/types";
import { anon, rpc } from "@/lib/db";
import { tx } from "@/lib/i18n/text";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function TablePage({ params }: PageProps<"/[locale]/mesa/[token]">) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const tm = await getTranslations("menu");
  const valid = /^[A-Za-z0-9_-]{10,64}$/.test(token);
  const [info, catalog, settings] = await Promise.all([
    valid ? rpc<TableInfo | null>(anon, "public.table_lookup", [token]) : Promise.resolve(null),
    getCatalog(), getPublicSettings(),
  ]);
  let state: GuestState | null = null;
  const g = info ? await readGuestToken(token) : null;
  if (g) state = await rpc<GuestState>(anon, "public.guest_session_orders", [g]).catch(() => null);
  return (
    <TableApp token={token} info={info} initialState={state} catalog={catalog}
      allergyNotice={tx(settings.menu_notice.allergy_notice, locale) || tm("allergyNotice")} />
  );
}

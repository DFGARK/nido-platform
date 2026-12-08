import type { I18nText } from "@/lib/i18n/text";

export interface TableInfo {
  table_label: string; qr_ordering_enabled: boolean; session_open: boolean; code_required: boolean; self_start: boolean; out_of_service: boolean;
}
export interface GuestOrder {
  id: string; code: string; status: string; payment_status: string; total_cents: number; created_at: string;
  items: { name: I18nText; quantity: number; status: string; line_total_cents: number; modifiers: I18nText[] }[];
}
export interface GuestState { table_label: string; orders: GuestOrder[]; requests: { kind: string; status: string; created_at: string }[] }
export type CartIssue = { index?: number; code: string; product_id?: string; unit_cents?: number };
export interface PricedCart { lines: { product_id: string; quantity: number; unit_cents: number; line_total_cents: number }[]; subtotal_cents: number; issues: CartIssue[] }

/**
 * WhatsApp integration — phase 1: official wa.me links with a prefilled message.
 * Opening the link does NOT mean the message was sent. A WhatsApp Business API
 * provider can implement `WhatsAppProvider` later (disabled until authorized).
 */
export function normalizeWhatsApp(num: string | null | undefined): string | null {
  if (!num) return null;
  const digits = num.replace(/[^0-9]/g, "");
  return digits.length >= 8 ? digits : null;
}

export function whatsappLink(num: string | null | undefined, message: string | null): string | null {
  const n = normalizeWhatsApp(num);
  if (!n) return null;
  return `https://wa.me/${n}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

export interface WhatsAppProvider {
  /** Must only report "sent"/"delivered" when the provider confirms it. */
  sendTemplate(to: string, template: string, params: Record<string, string>): Promise<{ status: "queued" | "sent" | "failed"; reference?: string }>;
}

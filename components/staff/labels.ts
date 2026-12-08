import type { Tone } from "@/components/ui/Badge";

export const RES_LABEL: Record<string, [string, Tone]> = {
  pending: ["Pendiente", "warning"], confirmed: ["Confirmada", "success"], checked_in: ["En sitio", "info"], in_progress: ["En curso", "info"],
  completed: ["Completada", "sage"], cancelled: ["Cancelada", "neutral"], rejected: ["Rechazada", "danger"], expired: ["Expirada", "neutral"],
  no_show: ["No asistió", "neutral"], draft: ["Borrador", "neutral"],
};
export const ORDER_LABEL: Record<string, [string, Tone]> = {
  pending_acceptance: ["Por aprobar", "warning"], new: ["Nuevo", "info"], accepted: ["Aceptado", "info"], in_preparation: ["En preparación", "honey"],
  ready: ["Listo", "success"], delivered: ["Entregado", "sage"], cancelled: ["Cancelado", "danger"], closed: ["Cerrado", "neutral"],
};
export const PAY_LABEL: Record<string, [string, Tone]> = {
  pending: ["Pendiente", "warning"], partial: ["Parcial", "honey"], paid: ["Pagado", "success"], refunded: ["Reembolsado", "neutral"], void: ["Anulado", "neutral"],
};
export const EVENT_LABEL: Record<string, [string, Tone]> = {
  received: ["Recibida", "warning"], in_review: ["En revisión", "info"], quote_sent: ["Cotización enviada", "info"], awaiting_deposit: ["Esperando anticipo", "honey"],
  confirmed: ["Confirmado", "success"], in_preparation: ["En preparación", "honey"], done: ["Realizado", "sage"], cancelled: ["Cancelado", "neutral"],
};
export const SOURCE_LABEL: Record<string, string> = { qr: "QR", staff: "Mesero", pos: "Caja", web: "Web", phone: "Teléfono", whatsapp: "WhatsApp", walk_in: "Sin cita" };

/** "1 niño · 2 adultos" with correct Spanish plurals. */
export function party(children: number, adults: number): string {
  return `${children} ${children === 1 ? "niño" : "niños"} · ${adults} ${adults === 1 ? "adulto" : "adultos"}`;
}

export const INV_KIND: Record<string, string> = { purchase: "Compra", consumption: "Consumo", adjustment: "Ajuste", waste: "Merma", return: "Devolución", transfer: "Traslado", correction: "Corrección" };
export const UNIT_LABEL: Record<string, string> = { g: "g", kg: "kg", ml: "ml", l: "l", unit: "unid.", oz: "oz", lb: "lb" };

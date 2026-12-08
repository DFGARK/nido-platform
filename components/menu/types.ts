import type { Category, Product } from "@/features/catalog/queries";
export type { Category, Product };

export interface CartLine {
  key: string; // stable id of the line
  product_id: string;
  modifier_ids: string[];
  quantity: number;
  notes: string;
  unit_cents: number; // client-side estimate; the server recalculates
}

export function unitPrice(p: Product, modifierIds: string[]): number {
  let u = p.price_cents;
  for (const g of p.groups) for (const m of g.modifiers) if (modifierIds.includes(m.id)) u += m.price_delta_cents;
  return Math.max(0, u);
}

export function defaultSelection(p: Product): string[] {
  return p.groups.flatMap((g) => (g.min_select > 0 ? g.modifiers.filter((m) => m.is_default && !m.sold_out).slice(0, g.max_select).map((m) => m.id) : []));
}

export function selectionValid(p: Product, ids: string[]): boolean {
  return p.groups.every((g) => {
    const n = g.modifiers.filter((m) => ids.includes(m.id)).length;
    return n >= g.min_select && n <= g.max_select;
  });
}

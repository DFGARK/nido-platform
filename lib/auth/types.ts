export type Permission =
  | "orders.view" | "orders.create" | "orders.manage" | "orders.serve" | "kitchen.operate"
  | "tables.operate" | "tables.manage" | "menu.manage" | "menu.availability"
  | "payments.register" | "payments.void" | "payments.refund" | "discounts.apply" | "cash.manage" | "finance.view"
  | "reservations.view" | "reservations.manage" | "reception.operate" | "playroom.override_capacity"
  | "events.manage" | "customers.view" | "customers.manage" | "inventory.view" | "inventory.manage"
  | "promotions.manage" | "reports.view" | "reports.export" | "staff.manage" | "content.manage"
  | "settings.manage" | "audit.view";

export interface StaffContext {
  staff_id: string;
  business_id: string;
  business_slug: string;
  business_name: string;
  is_demo: boolean;
  display_name: string;
  mfa_required: boolean;
  is_owner: boolean;
  roles: { key: string; name: string }[];
  permissions: Permission[];
}

export interface Session {
  userId: string;
  email: string | null;
  backend: "demo" | "supabase";
  staff: StaffContext | null;
}

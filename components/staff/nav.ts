import type { Permission } from "@/lib/auth/types";

export interface NavItem { href: string; label: string; icon: string; perms?: Permission[] }

export const ADMIN_NAV: { group: string; items: NavItem[] }[] = [
  { group: "General", items: [
    { href: "/admin", label: "Inicio", icon: "home" },
    { href: "/admin/orders", label: "Pedidos", icon: "receipt", perms: ["orders.view"] },
    { href: "/admin/tables", label: "Mesas y QR", icon: "table", perms: ["tables.operate", "tables.manage"] },
    { href: "/admin/reservations", label: "Reservaciones", icon: "calendar", perms: ["reservations.view"] },
    { href: "/admin/events", label: "Cumpleaños y eventos", icon: "cake", perms: ["events.manage"] },
  ] },
  { group: "Negocio", items: [
    { href: "/admin/menu", label: "Menú", icon: "cup", perms: ["menu.manage", "menu.availability"] },
    { href: "/admin/inventory", label: "Inventario", icon: "box", perms: ["inventory.view"] },
    { href: "/admin/customers", label: "Clientes", icon: "users", perms: ["customers.view"] },
    { href: "/admin/promotions", label: "Promociones", icon: "tag", perms: ["promotions.manage"] },
    { href: "/admin/reports", label: "Reportes", icon: "chart", perms: ["reports.view"] },
  ] },
  { group: "Administración", items: [
    { href: "/admin/content", label: "Sitio web", icon: "globe", perms: ["content.manage"] },
    { href: "/admin/staff", label: "Personal y roles", icon: "badge", perms: ["staff.manage"] },
    { href: "/admin/settings", label: "Configuración", icon: "gear", perms: ["settings.manage"] },
    { href: "/admin/audit", label: "Auditoría", icon: "shield", perms: ["audit.view"] },
  ] },
];

export const APPS: NavItem[] = [
  { href: "/kitchen", label: "Cocina", icon: "flame", perms: ["kitchen.operate"] },
  { href: "/service", label: "Servicio", icon: "bell", perms: ["orders.serve", "tables.operate"] },
  { href: "/reception", label: "Recepción", icon: "door", perms: ["reception.operate"] },
  { href: "/pos", label: "Caja", icon: "cash", perms: ["payments.register"] },
];

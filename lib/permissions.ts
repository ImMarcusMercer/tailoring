import type { Role } from "./types";

export type AppSection =
  | "dashboard"
  | "designs"
  | "orders"
  | "measurements"
  | "fittings"
  | "payments"
  | "customers"
  | "inventory"
  | "suppliers"
  | "reports"
  | "audit"
  | "settings"
  | "designAdmin"
  | "customDesign";

const sectionRoles: Record<AppSection, readonly Role[]> = {
  dashboard: ["owner", "admin", "staff", "customer"],
  designs: ["owner", "admin", "staff", "customer"],
  orders: ["owner", "admin", "staff", "customer"],
  measurements: ["owner", "admin", "staff", "customer"],
  fittings: ["owner", "admin", "staff", "customer"],
  payments: ["owner", "admin", "staff", "customer"],
  customers: ["owner", "admin", "staff"],
  inventory: ["owner", "admin", "staff"],
  suppliers: ["owner", "admin", "staff"],
  reports: ["owner", "admin", "staff"],
  audit: ["owner", "admin"],
  settings: ["owner", "admin", "staff", "customer"],
  designAdmin: ["owner", "admin"],
  customDesign: ["owner", "admin"],
};

export function canAccess(role: Role, section: AppSection) {
  // Operational sections retain customer scope; assigned artwork is authorized separately.
  return sectionRoles[section].includes(role === "designer" ? "customer" : role);
}

export function canGenerateArtwork(role:Role){return ['designer','staff','admin','owner'].includes(role);}

export function isCustomerRole(role: Role) {
  return role === "customer" || role === "designer";
}

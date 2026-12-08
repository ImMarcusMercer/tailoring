import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser, type CurrentUser } from "./current-user";
import { canAccess, type AppSection } from "./permissions";
import type { Role } from "./types";

const inheritedRoles: Record<Role, readonly Role[]> = {
  customer: ['customer'],
  designer: ['customer','designer'],
  staff: ['customer','staff'],
  admin: ['customer','staff','designer','admin'],
  owner: ['customer','staff','designer','admin','owner'],
};

export function hasAtLeastRole(role: Role, required: Role) {
  return inheritedRoles[role].includes(required);
}

export async function requireRole(required: Role): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!hasAtLeastRole(user.role, required)) redirect("/forbidden");
  return user;
}

export async function requireSection(section: AppSection): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!canAccess(user.role, section)) redirect("/forbidden");
  return user;
}

export async function requireOwner({ requireAal2 = false } = {}) {
  const user = await requireRole("owner");
  if (requireAal2 && !user.demo && user.aal !== "aal2") {
    redirect("/settings?security=mfa-required");
  }
  return user;
}

export async function requireAdmin({ requireAal2 = false } = {}) {
  const user = await requireRole("admin");
  if (requireAal2 && !user.demo && user.aal !== "aal2") {
    redirect("/settings?security=mfa-required");
  }
  return user;
}

import {
  type AuthUser,
  normalizeSystemRole,
  permissionsForRoles,
  type SystemRole,
} from "@enc/contracts";
import type { User } from "@prisma/client";

type AuthUserSource = Pick<
  User,
  | "id"
  | "email"
  | "displayName"
  | "systemRole"
  | "isActive"
  | "accountStatus"
  | "serviceNumber"
  | "rank"
  | "phone"
  | "lockedUntil"
  | "lastLoginAt"
  | "mustChangePassword"
> & { pinHash?: string | null; userRoles?: Array<{ role: SystemRole }> };

export function resolveUserRoles(user: AuthUserSource): SystemRole[] {
  const explicit = user.userRoles?.map((r) => r.role) ?? [];
  const roles = explicit.length > 0 ? explicit : [user.systemRole];
  // Migration compatibility: legacy ADMIN behaves as SYSTEM_ADMIN.
  const normalized = new Set<SystemRole>(roles);
  if (normalized.has("ADMIN")) normalized.add("SYSTEM_ADMIN");
  return [...normalized];
}

export function toAuthUser(user: AuthUserSource): AuthUser {
  const roles = resolveUserRoles(user);
  const primary = normalizeSystemRole(user.systemRole);
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    systemRole: primary,
    roles,
    permissions: permissionsForRoles(roles),
    isActive: user.isActive,
    status: user.accountStatus,
    serviceNumber: user.serviceNumber,
    rank: user.rank,
    phone: user.phone,
    locked: Boolean(user.lockedUntil && user.lockedUntil > new Date()),
    pinIssued: Boolean(user.pinHash),
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
  };
}

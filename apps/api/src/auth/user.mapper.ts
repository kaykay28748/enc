import type { AuthUser } from "@enc/contracts";
import type { User } from "@prisma/client";

type AuthUserSource = Pick<
  User,
  "id" | "email" | "displayName" | "systemRole" | "isActive" | "lastLoginAt"
>;

export function toAuthUser(user: AuthUserSource): AuthUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    systemRole: user.systemRole,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
  };
}

import type { SystemRole } from "@enc/contracts";
import type { ReactNode } from "react";
import { hasAnyRole } from "../lib/roles";
import { Forbidden } from "../pages/Forbidden";
import { useCurrentUser } from "./auth-hooks";

export function RequireRole({
  requiredRole,
  children,
}: {
  requiredRole: SystemRole | SystemRole[];
  children: ReactNode;
}) {
  const { data: user } = useCurrentUser();
  const required = Array.isArray(requiredRole) ? requiredRole : [requiredRole];

  if (!hasAnyRole(user, required)) {
    return <Forbidden />;
  }

  return children;
}

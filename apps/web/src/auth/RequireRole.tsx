import type { SystemRole } from "@enc/contracts";
import type { ReactNode } from "react";
import { Forbidden } from "../pages/Forbidden";
import { useCurrentUser } from "./auth-hooks";

export function RequireRole({
  requiredRole,
  children,
}: {
  requiredRole: SystemRole;
  children: ReactNode;
}) {
  const { data: user } = useCurrentUser();

  if (!user || user.systemRole !== requiredRole) {
    return <Forbidden />;
  }

  return children;
}

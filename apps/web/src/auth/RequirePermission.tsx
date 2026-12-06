import type { Permission } from "@enc/contracts";
import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useCurrentUser } from "./auth-hooks";

export function RequirePermission({
  requiredPermissions,
  children,
}: {
  requiredPermissions: Permission[];
  children: ReactNode;
}) {
  const { data: user } = useCurrentUser();
  const permitted = requiredPermissions.every((permission) =>
    user?.permissions.includes(permission),
  );

  return permitted ? children : <Navigate to="/403" replace />;
}

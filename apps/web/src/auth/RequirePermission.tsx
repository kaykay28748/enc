import type { Permission } from "@enc/contracts";
import type { ReactNode } from "react";
import { Forbidden } from "../pages/Forbidden";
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

  return permitted ? children : <Forbidden />;
}

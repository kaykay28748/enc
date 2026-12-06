import { hasPermission, permissionsForRoles } from "@enc/contracts";
import { describe, expect, it } from "vitest";

describe("SYSTEM_ADMIN permissions", () => {
  const permissions = permissionsForRoles(["SYSTEM_ADMIN"]);

  it("grants the specified operational permissions", () => {
    expect(permissions).toEqual(
      expect.arrayContaining([
        "user:read",
        "user:create",
        "user:update",
        "user:role_assign",
        "user:status_change",
        "auth:reset_credentials",
        "audit:read",
        "system:health_read",
        "system:backup_trigger",
      ]),
    );
  });

  it("does not grant academic content, enrollment, grading, or configuration access", () => {
    for (const permission of [
      "assessment:read",
      "assessment:manage",
      "grade:read",
      "grade:manage",
      "grade:override",
      "enrollment:manage",
      "system:configure",
    ] as const) {
      expect(hasPermission("SYSTEM_ADMIN", permission)).toBe(false);
    }
  });

  it("keeps the legacy ADMIN role as a compatibility super-role", () => {
    expect(hasPermission("ADMIN", "grade:override")).toBe(true);
  });
});

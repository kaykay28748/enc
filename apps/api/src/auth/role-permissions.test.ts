import { hasPermission, permissionsForRoles } from "@enc/contracts";
import { describe, expect, it } from "vitest";

describe("SYSTEM_ADMIN permissions", () => {
  const permissions = permissionsForRoles(["SYSTEM_ADMIN"]);

  it("grants the specified operational permissions", () => {
    expect([...permissions].sort()).toEqual(
      [
        "user:read",
        "user:create",
        "user:update",
        "user:role_assign",
        "user:status_change",
        "auth:reset_credentials",
        "audit:read",
        "system:health_read",
        "system:backup_trigger",
      ].sort(),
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
      "intake:read",
      "course:structure_read",
      "course:structure_manage",
      "term:create",
      "candidate:register",
      "instructor:assign",
      "exam:schedule",
      "system:configure",
    ] as const) {
      expect(hasPermission("SYSTEM_ADMIN", permission)).toBe(false);
    }
  });

  it("keeps the legacy ADMIN role as a compatibility super-role", () => {
    expect(hasPermission("ADMIN", "grade:override")).toBe(true);
  });
});

describe("ACADEMIC_REGISTRAR permissions", () => {
  const permissions = permissionsForRoles(["ACADEMIC_REGISTRAR"]);

  it("grants only the registrar workspace permissions", () => {
    expect([...permissions].sort()).toEqual(
      [
        "intake:read",
        "intake:create",
        "intake:update",
        "candidate:register",
        "term:create",
        "course:structure_read",
        "course:structure_manage",
        "enrollment:manage",
        "instructor:assign",
        "exam:schedule",
        "attendance:read",
      ].sort(),
    );
  });

  it("does not grant system administration, exam content, grading, or audit access", () => {
    for (const permission of [
      "user:read",
      "user:create",
      "auth:reset_credentials",
      "course:manage",
      "user:update",
      "user:role_assign",
      "user:status_change",
      "content:manage",
      "content:read",
      "assessment:read",
      "assessment:manage",
      "grade:read",
      "grade:manage",
      "audit:read",
      "system:health_read",
    ] as const) {
      expect(hasPermission("ACADEMIC_REGISTRAR", permission)).toBe(false);
    }
  });
});

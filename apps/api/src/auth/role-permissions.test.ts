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
        "exam:read",
        "attendance:read",
        "results:read",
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
      "grade:override",
      "results:submit",
      "results:verify",
      "results:approve",
      "results:publish",
      "audit:read",
      "system:health_read",
    ] as const) {
      expect(hasPermission("ACADEMIC_REGISTRAR", permission)).toBe(false);
    }
  });
});

describe("EXAM_OFFICER permissions", () => {
  it("grants examination governance and results processing permissions", () => {
    for (const permission of [
      "assessment:approve",
      "exam:schedule",
      "grade:read",
      "grade:override",
      "results:read",
      "results:verify",
      "results:approve",
      "results:publish",
      "results:lock",
      "results:correct",
      "audit:read",
    ] as const) {
      expect(hasPermission("EXAM_OFFICER", permission)).toBe(true);
    }
  });

  it("does not grant unrelated admin or instructor content-creation permissions", () => {
    for (const permission of [
      "user:read",
      "user:create",
      "user:manage",
      "auth:reset_credentials",
      "system:health_read",
      "system:backup_trigger",
      "results:submit",
      "enrollment:manage",
    ] as const) {
      expect(hasPermission("EXAM_OFFICER", permission)).toBe(false);
    }
  });
});

describe("INSTRUCTOR and STUDENT permissions", () => {
  it("allows instructors to submit results but not approve/publish official results", () => {
    expect(hasPermission("INSTRUCTOR", "results:submit")).toBe(true);
    expect(hasPermission("INSTRUCTOR", "results:correct")).toBe(true);
    expect(hasPermission("INSTRUCTOR", "results:approve")).toBe(false);
    expect(hasPermission("INSTRUCTOR", "results:publish")).toBe(false);
    expect(hasPermission("INSTRUCTOR", "assessment:approve")).toBe(false);
    expect(hasPermission("INSTRUCTOR", "grade:override")).toBe(false);
  });

  it("keeps students read-only for published learning/results access", () => {
    expect(hasPermission("STUDENT", "results:read")).toBe(true);
    expect(hasPermission("STUDENT", "results:submit")).toBe(false);
    expect(hasPermission("STUDENT", "grade:manage")).toBe(false);
  });
});

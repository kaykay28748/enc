import type { SystemRole } from "@enc/contracts";

export const systemRoles: SystemRole[] = ["ADMIN", "INSTRUCTOR", "STUDENT"];

export const roleLabels: Record<SystemRole, string> = {
  ADMIN: "Administrator",
  INSTRUCTOR: "Instructor",
  STUDENT: "Student",
};

export function canManageCourses(role: SystemRole | undefined): boolean {
  return role === "ADMIN" || role === "INSTRUCTOR";
}

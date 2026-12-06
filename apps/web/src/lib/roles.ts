import type { CourseRole, EnrollmentStatus, SystemRole } from "@enc/contracts";

export const systemRoles: SystemRole[] = [
  "SYSTEM_ADMIN",
  "ACADEMIC_REGISTRAR",
  "EXAM_OFFICER",
  "COMMAND_VIEWER",
  "INSTRUCTOR",
  "STUDENT",
];

export const roleLabels: Record<SystemRole, string> = {
  ADMIN: "Administrator (legacy)",
  SYSTEM_ADMIN: "System Admin",
  ACADEMIC_REGISTRAR: "Academic Registrar",
  EXAM_OFFICER: "Exam Officer",
  COMMAND_VIEWER: "Command Viewer",
  INSTRUCTOR: "Instructor",
  STUDENT: "Student",
};

export const courseRoles: CourseRole[] = ["INSTRUCTOR", "STUDENT"];

export const courseRoleLabels: Record<CourseRole, string> = {
  INSTRUCTOR: "Instructor",
  STUDENT: "Student",
};

export const enrollmentStatuses: EnrollmentStatus[] = ["ACTIVE", "INACTIVE"];

export const enrollmentStatusLabels: Record<EnrollmentStatus, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
};

export function hasAnyRole(
  user: { systemRole?: SystemRole; roles?: SystemRole[] } | null | undefined,
  roles: SystemRole[],
): boolean {
  if (!user) return false;
  const owned = new Set(user.roles?.length ? user.roles : user.systemRole ? [user.systemRole] : []);
  // legacy alias compatibility
  if (owned.has("ADMIN")) owned.add("SYSTEM_ADMIN");
  const wanted = new Set<SystemRole>(roles);
  if (wanted.has("ADMIN")) wanted.add("SYSTEM_ADMIN");
  for (const role of wanted) if (owned.has(role)) return true;
  return false;
}

export function canManageCourses(role: SystemRole | undefined): boolean {
  return role === "ADMIN" || role === "SYSTEM_ADMIN" || role === "ACADEMIC_REGISTRAR" || role === "INSTRUCTOR";
}

import type { CourseRole, EnrollmentStatus, SystemRole } from "@enc/contracts";

export const systemRoles: SystemRole[] = ["ADMIN", "INSTRUCTOR", "STUDENT"];

export const roleLabels: Record<SystemRole, string> = {
  ADMIN: "Administrator",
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

export function canManageCourses(role: SystemRole | undefined): boolean {
  return role === "ADMIN" || role === "INSTRUCTOR";
}

export function canManageCourse(
  role: SystemRole | undefined,
  userId: string | undefined,
  instructorId: string,
): boolean {
  return role === "ADMIN" || (role === "INSTRUCTOR" && userId === instructorId);
}

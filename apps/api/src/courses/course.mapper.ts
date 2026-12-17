import { type AuthUser, type Course, hasPermission, normalizeSystemRole } from "@enc/contracts";
import type { Prisma } from "@prisma/client";

export function courseInclude(userId: string) {
  return {
    term: true,
    instructor: {
      select: {
        id: true,
        displayName: true,
        email: true,
      },
    },
    _count: {
      select: {
        enrollments: true,
        sections: true,
      },
    },
    sections: {
      include: {
        _count: {
          select: {
            enrollments: true,
          },
        },
      },
    },
    enrollments: {
      where: { userId, status: "ACTIVE" },
      select: { role: true },
      take: 1,
    },
    modules: {
      where: { moduleInstructors: { some: { instructorId: userId } } },
      select: { id: true },
      take: 1,
    },
  } satisfies Prisma.CourseInclude;
}

type CourseWithRelations = Prisma.CourseGetPayload<{
  include: ReturnType<typeof courseInclude>;
}>;

export function toCourse(course: CourseWithRelations, actor: AuthUser): Course {
  const roles = actor.roles?.length ? actor.roles : [actor.systemRole];
  const isCourseInstructor =
    course.instructorId === actor.id ||
    course.enrollments.some((enrollment) => enrollment.role === "INSTRUCTOR") ||
    course.modules.length > 0;
  const isAdminLike =
    hasPermission(roles, "course:manage") ||
    roles.map(normalizeSystemRole).some((r) => r === "SYSTEM_ADMIN" || r === "ACADEMIC_REGISTRAR");
  const canManageCourse =
    !course.archivedAt &&
    (isAdminLike ||
      ((roles.includes("INSTRUCTOR") || actor.systemRole === "INSTRUCTOR") && isCourseInstructor));
  const canViewRoster =
    isAdminLike ||
    ((roles.includes("INSTRUCTOR") || actor.systemRole === "INSTRUCTOR") && isCourseInstructor);
  const canOverseeAssessments =
    !course.archivedAt &&
    hasPermission(roles, "assessment:manage") &&
    (isAdminLike || isCourseInstructor || roles.map(normalizeSystemRole).includes("EXAM_OFFICER"));
  const canReadGrades =
    !course.archivedAt &&
    hasPermission(roles, "grade:read") &&
    (isAdminLike || isCourseInstructor || hasPermission(roles, "grade:override"));

  return {
    id: course.id,
    termId: course.termId,
    code: course.code,
    title: course.title,
    description: course.description,
    isPromotional: course.isPromotional,
    instructorId: course.instructorId,
    archivedAt: course.archivedAt ? course.archivedAt.toISOString() : null,
    promotionalCourseId: course.promotionalCourseId ?? null,
    offeringYear: course.offeringYear ?? null,
    offeringNumber: course.offeringNumber ?? null,
    term: {
      id: course.term.id,
      name: course.term.name,
      startsAt: course.term.startsAt.toISOString(),
      endsAt: course.term.endsAt.toISOString(),
    },
    instructor: course.instructor
      ? {
          id: course.instructor.id,
          displayName: course.instructor.displayName,
          email: course.instructor.email,
        }
      : null,
    sections: course.sections.map((section) => ({
      id: section.id,
      courseId: section.courseId,
      name: section.name,
      capacity: section.capacity ?? null,
      enrollmentCount: section._count.enrollments,
      createdAt: section.createdAt.toISOString(),
      updatedAt: section.updatedAt.toISOString(),
    })),
    access: {
      canManageCourse,
      canViewRoster,
      canManageEnrollments:
        !course.archivedAt &&
        (hasPermission(roles, "enrollment:manage") ||
          roles
            .map(normalizeSystemRole)
            .some((r) => r === "SYSTEM_ADMIN" || r === "ACADEMIC_REGISTRAR")),
      canArchiveCourse:
        hasPermission(roles, "course:manage") ||
        roles
          .map(normalizeSystemRole)
          .some((r) => r === "SYSTEM_ADMIN" || r === "ACADEMIC_REGISTRAR"),
      canOverseeAssessments,
      canReadGrades,
    },
    sectionCount: course._count.sections,
    enrollmentCount: course._count.enrollments,
    createdAt: course.createdAt.toISOString(),
    updatedAt: course.updatedAt.toISOString(),
  };
}

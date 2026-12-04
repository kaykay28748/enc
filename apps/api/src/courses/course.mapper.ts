import type { AuthUser, Course } from "@enc/contracts";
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
        sections: true,
        enrollments: true,
      },
    },
    enrollments: {
      where: { userId, status: "ACTIVE" },
      select: { role: true },
      take: 1,
    },
  } satisfies Prisma.CourseInclude;
}

type CourseWithRelations = Prisma.CourseGetPayload<{
  include: ReturnType<typeof courseInclude>;
}>;

export function toCourse(course: CourseWithRelations, actor: AuthUser): Course {
  const isCourseInstructor =
    course.instructorId === actor.id ||
    course.enrollments.some((enrollment) => enrollment.role === "INSTRUCTOR");
  const canManageCourse =
    !course.archivedAt &&
    (actor.systemRole === "ADMIN" || (actor.systemRole === "INSTRUCTOR" && isCourseInstructor));

  return {
    id: course.id,
    termId: course.termId,
    code: course.code,
    title: course.title,
    description: course.description,
    instructorId: course.instructorId,
    archivedAt: course.archivedAt ? course.archivedAt.toISOString() : null,
    term: {
      id: course.term.id,
      name: course.term.name,
      startsAt: course.term.startsAt.toISOString(),
      endsAt: course.term.endsAt.toISOString(),
    },
    instructor: {
      id: course.instructor.id,
      displayName: course.instructor.displayName,
      email: course.instructor.email,
    },
    access: {
      canManageCourse,
      canViewRoster:
        actor.systemRole === "ADMIN" || (actor.systemRole === "INSTRUCTOR" && isCourseInstructor),
      canManageEnrollments: actor.systemRole === "ADMIN" && !course.archivedAt,
      canArchiveCourse: actor.systemRole === "ADMIN",
    },
    sectionCount: course._count.sections,
    enrollmentCount: course._count.enrollments,
    createdAt: course.createdAt.toISOString(),
    updatedAt: course.updatedAt.toISOString(),
  };
}

import type { Course } from "@enc/contracts";
import type { Prisma } from "@prisma/client";

export const courseInclude = {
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
} satisfies Prisma.CourseInclude;

type CourseWithRelations = Prisma.CourseGetPayload<{
  include: typeof courseInclude;
}>;

export function toCourse(course: CourseWithRelations): Course {
  return {
    id: course.id,
    termId: course.termId,
    code: course.code,
    title: course.title,
    description: course.description,
    instructorId: course.instructorId,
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
    sectionCount: course._count.sections,
    enrollmentCount: course._count.enrollments,
    createdAt: course.createdAt.toISOString(),
    updatedAt: course.updatedAt.toISOString(),
  };
}

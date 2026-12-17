import type { Enrollment } from "@enc/contracts";
import type { Prisma } from "@prisma/client";

export const enrollmentInclude = {
  user: {
    select: {
      id: true,
      displayName: true,
      email: true,
      serviceNumber: true,
      rank: true,
      systemRole: true,
    },
  },
  section: {
    select: {
      id: true,
      name: true,
      capacity: true,
    },
  },
} satisfies Prisma.EnrollmentInclude;

type EnrollmentWithRelations = Prisma.EnrollmentGetPayload<{
  include: typeof enrollmentInclude;
}>;

export function toEnrollment(enrollment: EnrollmentWithRelations): Enrollment {
  return {
    id: enrollment.id,
    courseId: enrollment.courseId,
    userId: enrollment.userId,
    sectionId: enrollment.sectionId,
    role: enrollment.role,
    status: enrollment.status,
    user: {
      id: enrollment.user.id,
      displayName: enrollment.user.displayName,
      email: enrollment.user.email,
      serviceNumber: enrollment.user.serviceNumber ?? null,
      rank: enrollment.user.rank ?? null,
      systemRole: enrollment.user.systemRole,
    },
    section: enrollment.section
      ? {
          id: enrollment.section.id,
          name: enrollment.section.name,
          capacity: enrollment.section.capacity ?? null,
        }
      : null,
    createdAt: enrollment.createdAt.toISOString(),
    updatedAt: enrollment.updatedAt.toISOString(),
  };
}

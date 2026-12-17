import type { Section } from "@enc/contracts";
import type { Prisma } from "@prisma/client";

export const sectionInclude = {
  _count: {
    select: {
      enrollments: true,
    },
  },
} satisfies Prisma.SectionInclude;

type SectionWithRelations = Prisma.SectionGetPayload<{
  include: typeof sectionInclude;
}>;

export function toSection(section: SectionWithRelations): Section {
  return {
    id: section.id,
    courseId: section.courseId,
    name: section.name,
    capacity: section.capacity ?? null,
    enrollmentCount: section._count.enrollments,
    createdAt: section.createdAt.toISOString(),
    updatedAt: section.updatedAt.toISOString(),
  };
}

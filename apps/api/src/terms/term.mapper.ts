import type { Term } from "@enc/contracts";
import type { Prisma } from "@prisma/client";

type TermWithCount = Prisma.TermGetPayload<{
  include: { _count: { select: { courses: true } } };
}>;

export function toTerm(term: TermWithCount): Term {
  return {
    id: term.id,
    name: term.name,
    startsAt: term.startsAt.toISOString(),
    endsAt: term.endsAt.toISOString(),
    courseCount: term._count.courses,
    createdAt: term.createdAt.toISOString(),
    updatedAt: term.updatedAt.toISOString(),
  };
}

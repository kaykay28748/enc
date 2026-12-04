import type {
  AuthUser,
  CreateTermInput,
  Term,
  TermList,
  TermListQuery,
  UpdateTermInput,
} from "@enc/contracts";
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { writeAuditEvent } from "../common/audit-event.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { toTerm } from "./term.mapper.js";

const termInclude = {
  _count: { select: { courses: true } },
} satisfies Prisma.TermInclude;

@Injectable()
export class TermsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(query: TermListQuery): Promise<TermList> {
    const where: Prisma.TermWhereInput = {};

    if (query.q) {
      where.name = { contains: query.q, mode: "insensitive" };
    }

    if (!query.includeArchived) {
      where.archivedAt = null;
    }

    const [terms, total] = await this.prisma.$transaction([
      this.prisma.term.findMany({
        where,
        include: termInclude,
        orderBy: [{ startsAt: "desc" }, { name: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.term.count({ where }),
    ]);

    return {
      items: terms.map(toTerm),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async create(actor: AuthUser, input: CreateTermInput): Promise<Term> {
    await this.assertNameAvailable(input.name);

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const term = await transaction.term.create({
          data: {
            name: input.name,
            startsAt: new Date(input.startsAt),
            endsAt: new Date(input.endsAt),
          },
          include: termInclude,
        });

        await writeAuditEvent(transaction, actor.id, "term.created", "Term", term.id, {
          name: term.name,
          startsAt: term.startsAt.toISOString(),
          endsAt: term.endsAt.toISOString(),
        });

        return toTerm(term);
      });
    } catch (error) {
      this.rethrowDuplicateName(error);
      throw error;
    }
  }

  async update(actor: AuthUser, termId: string, input: UpdateTermInput): Promise<Term> {
    const existing = await this.prisma.term.findUnique({
      where: { id: termId },
    });

    if (!existing) {
      throw new NotFoundException("Term not found.");
    }

    await this.assertNameAvailable(input.name, termId);

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const term = await transaction.term.update({
          where: { id: termId },
          data: {
            name: input.name,
            startsAt: new Date(input.startsAt),
            endsAt: new Date(input.endsAt),
          },
          include: termInclude,
        });

        await writeAuditEvent(transaction, actor.id, "term.updated", "Term", term.id, {
          before: {
            name: existing.name,
            startsAt: existing.startsAt.toISOString(),
            endsAt: existing.endsAt.toISOString(),
          },
          after: {
            name: term.name,
            startsAt: term.startsAt.toISOString(),
            endsAt: term.endsAt.toISOString(),
          },
        });

        return toTerm(term);
      });
    } catch (error) {
      this.rethrowDuplicateName(error);
      throw error;
    }
  }

  async setArchived(actor: AuthUser, termId: string, archived: boolean): Promise<Term> {
    const existing = await this.prisma.term.findUnique({ where: { id: termId } });
    if (!existing) {
      throw new NotFoundException("Term not found.");
    }

    return this.prisma.$transaction(async (transaction) => {
      const archivedAt = archived ? new Date() : null;
      const term = await transaction.term.update({
        where: { id: termId },
        data: { archivedAt },
        include: termInclude,
      });
      await transaction.course.updateMany({ where: { termId }, data: { archivedAt } });

      await writeAuditEvent(
        transaction,
        actor.id,
        archived ? "term.archived" : "term.restored",
        "Term",
        term.id,
        { name: term.name, coursesAffected: true },
      );

      return toTerm(term);
    });
  }

  private async assertNameAvailable(name: string, excludeTermId?: string): Promise<void> {
    const duplicate = await this.prisma.term.findFirst({
      where: {
        name: { equals: name, mode: "insensitive" },
        ...(excludeTermId ? { id: { not: excludeTermId } } : {}),
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ConflictException("A term with this name already exists.");
    }
  }

  private rethrowDuplicateName(error: unknown): void {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      throw new ConflictException("A term with this name already exists.");
    }
  }
}

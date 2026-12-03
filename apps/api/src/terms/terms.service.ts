import type {
  AuthUser,
  CreateTermInput,
  Term,
  TermList,
  TermListQuery,
  UpdateTermInput,
} from "@enc/contracts";
import { ConflictException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import { toTerm } from "./term.mapper.js";

const termInclude = {
  _count: { select: { courses: true } },
} satisfies Prisma.TermInclude;

@Injectable()
export class TermsService {
  private readonly logger = new Logger(TermsService.name);

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(query: TermListQuery): Promise<TermList> {
    const where: Prisma.TermWhereInput = {};

    if (query.q) {
      where.name = { contains: query.q, mode: "insensitive" };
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
      const term = await this.prisma.term.create({
        data: {
          name: input.name,
          startsAt: new Date(input.startsAt),
          endsAt: new Date(input.endsAt),
        },
        include: termInclude,
      });

      await this.recordAudit(actor.id, "term.created", term.id, {
        name: term.name,
        startsAt: term.startsAt.toISOString(),
        endsAt: term.endsAt.toISOString(),
      });

      return toTerm(term);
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
      const term = await this.prisma.term.update({
        where: { id: termId },
        data: {
          name: input.name,
          startsAt: new Date(input.startsAt),
          endsAt: new Date(input.endsAt),
        },
        include: termInclude,
      });

      await this.recordAudit(actor.id, "term.updated", term.id, {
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
    } catch (error) {
      this.rethrowDuplicateName(error);
      throw error;
    }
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

  private async recordAudit(
    actorId: string,
    action: string,
    entityId: string,
    metadata: Prisma.InputJsonValue,
  ): Promise<void> {
    try {
      await this.prisma.auditEvent.create({
        data: {
          actorId,
          action,
          entityType: "Term",
          entityId,
          metadata,
        },
      });
    } catch (error) {
      this.logger.warn(`Could not write audit event: ${(error as Error).message}`);
    }
  }
}

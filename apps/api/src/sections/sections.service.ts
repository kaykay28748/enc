import type {
  AuthUser,
  CreateSectionInput,
  Section,
  SectionList,
  UpdateSectionInput,
} from "@enc/contracts";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { writeAuditEvent } from "../common/audit-event.js";
import { CourseAccessService } from "../courses/course-access.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { sectionInclude, toSection } from "./section.mapper.js";

@Injectable()
export class SectionsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CourseAccessService) private readonly courseAccess: CourseAccessService,
  ) {}

  async list(actor: AuthUser, courseId: string): Promise<SectionList> {
    await this.courseAccess.assertCanManage(actor, courseId);

    const sections = await this.prisma.section.findMany({
      where: { courseId },
      include: sectionInclude,
      orderBy: { name: "asc" },
    });

    return { items: sections.map(toSection) };
  }

  async create(actor: AuthUser, courseId: string, input: CreateSectionInput): Promise<Section> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const section = await transaction.section.create({
          data: {
            courseId,
            name: input.name,
          },
          include: sectionInclude,
        },
        await writeAuditEvent(
          transaction,
          actor.id,
          "section.created",
          "Section",
          section.id,
          {
            courseId,
            courseCode: course.code,
            name: section.name,
          },
        );

        return toSection(section);
      });
    } catch (error) {
      this.rethrowDuplicateName(error);
      throw error;
    }
  }

  async update(
    actor: AuthUser,
    courseId: string,
    sectionId: string,
    input: UpdateSectionInput,
  ): Promise<Section> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    const existing = await this.findSection(courseId, sectionId);

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const section = await transaction.section.update({
          where: { id: sectionId },
          data: {
            name: input.name,
          },
          include: sectionInclude,
        });

        await writeAuditEvent(
          transaction,
          actor.id,
          "section.updated",
          "Section",
          section.id,
          {
            courseId,
            courseCode: course.code,
            before: { name: existing.name },
            after: { name: section.name },
          },
        );

        return toSection(section);
      });
    } catch (error) {
      this.rethrowDuplicateName(error);
      throw error;
    }
  }

  async remove(actor: AuthUser, courseId: string, sectionId: string): Promise<void> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    const section = await this.findSection(courseId, sectionId);

    if (section._count.enrollments > 0) {
      throw new BadRequestException(
        "Move enrollments to another section before deleting this section.",
      );
    }

    try {
      await this.prisma.$transaction(async (transaction) => {
        await transaction.section.delete({
          where: { id: sectionId },
        });

        await writeAuditEvent(
          transaction,
          actor.id,
          "section.deleted",
          "Section",
          sectionId,
          {
            courseId,
            courseCode: course.code,
            name: section.name,
          },
        );
      });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2003") {
        throw new BadRequestException(
          "Move enrollments to another section before deleting this section.",
        );
      }

      throw error;
    }
  }

  private async findSection(courseId: string, sectionId: string) {
    const section = await this.prisma.section.findUnique({
      where: { id: sectionId },
      include: sectionInclude,
    });

    if (!section || section.courseId !== courseId) {
      throw new NotFoundException("Section not found.");
    }

    return section;
  }

  private rethrowDuplicateName(error: unknown): void {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      throw new ConflictException("A section with this name already exists in the course.");
    }
  }

}

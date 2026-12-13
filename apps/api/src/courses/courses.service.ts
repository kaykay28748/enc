import {
  type AuthUser,
  type Course,
  type CourseList,
  type CourseListQuery,
  type CreateCourseInput,
  hasPermission,
  normalizeSystemRole,
  type UpdateCourseDescriptionInput,
  type UpdateCourseInput,
} from "@enc/contracts";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { writeAuditEvent } from "../common/audit-event.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { courseInclude, toCourse } from "./course.mapper.js";

@Injectable()
export class CoursesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(actor: AuthUser, query: CourseListQuery): Promise<CourseList> {
    const where = this.visibilityWhere(actor);

    if (query.termId) {
      where.termId = query.termId;
    }
    if (query.isPromotional !== undefined) {
      where.isPromotional = query.isPromotional;
    }

    const roles = actor.roles?.length ? actor.roles : [actor.systemRole];
    const isAdminLike =
      hasPermission(roles, "course:manage") &&
      roles
        .map(normalizeSystemRole)
        .some((r) => r === "SYSTEM_ADMIN" || r === "ACADEMIC_REGISTRAR");
    if (!query.includeArchived || !isAdminLike) {
      where.archivedAt = null;
      where.term = { archivedAt: null };
    }

    if (query.q) {
      where.AND = [
        {
          OR: [
            { code: { contains: query.q, mode: "insensitive" } },
            { title: { contains: query.q, mode: "insensitive" } },
          ],
        },
      ];
    }

    const [courses, total] = await this.prisma.$transaction([
      this.prisma.course.findMany({
        where,
        include: courseInclude(actor.id),
        orderBy: [{ term: { startsAt: "desc" } }, { code: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.course.count({ where }),
    ]);

    return {
      items: courses.map((course) => toCourse(course, actor)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async get(actor: AuthUser, courseId: string): Promise<Course> {
    const course = await this.prisma.course.findFirst({
      where: {
        ...this.visibilityWhere(actor),
        id: courseId,
      },
      include: courseInclude(actor.id),
    });

    if (!course) {
      throw new NotFoundException("Course not found.");
    }

    return toCourse(course, actor);
  }

  async create(actor: AuthUser, input: CreateCourseInput): Promise<Course> {
    await this.assertTermExists(input.termId);
    const instructorId = await this.resolveInstructorForCreate(actor, input.instructorId);

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const course = await transaction.course.create({
          data: {
            termId: input.termId,
            code: input.code,
            title: input.title,
            description: input.description ?? null,
            instructorId,
          },
          include: courseInclude(actor.id),
        });

        await writeAuditEvent(transaction, actor.id, "course.created", "Course", course.id, {
          termId: course.termId,
          code: course.code,
          title: course.title,
          instructorId: course.instructorId,
        });

        return toCourse(course, actor);
      });
    } catch (error) {
      this.rethrowDuplicateCode(error);
      throw error;
    }
  }

  async update(actor: AuthUser, courseId: string, input: UpdateCourseInput): Promise<Course> {
    if (actor.systemRole === "INSTRUCTOR") {
      throw new ForbiddenException("Instructors cannot edit protected course metadata.");
    }
    const existing = await this.findEditableCourse(actor, courseId);
    await this.assertTermExists(input.termId);
    const instructorId = await this.resolveInstructorForUpdate(actor, existing, input.instructorId);

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const course = await transaction.course.update({
          where: { id: courseId },
          data: {
            termId: input.termId,
            code: input.code,
            title: input.title,
            description: input.description ?? null,
            instructorId,
          },
          include: courseInclude(actor.id),
        });

        await writeAuditEvent(transaction, actor.id, "course.updated", "Course", course.id, {
          before: {
            termId: existing.termId,
            code: existing.code,
            title: existing.title,
            description: existing.description,
            instructorId: existing.instructorId,
          },
          after: {
            termId: course.termId,
            code: course.code,
            title: course.title,
            description: course.description,
            instructorId: course.instructorId,
          },
        });

        return toCourse(course, actor);
      });
    } catch (error) {
      this.rethrowDuplicateCode(error);
      throw error;
    }
  }

  async updateDescription(
    actor: AuthUser,
    courseId: string,
    input: UpdateCourseDescriptionInput,
  ): Promise<Course> {
    const existing = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, description: true, archivedAt: true },
    });
    if (!existing) throw new NotFoundException("Course not found.");
    if (existing.archivedAt) throw new ForbiddenException("This course is archived and read-only.");
    // only assigned instructor (or course manager via access service rules that include instructor assignment) can update description
    await this.courseAccessLikeManage(actor, courseId);

    return this.prisma.$transaction(async (transaction) => {
      const course = await transaction.course.update({
        where: { id: courseId },
        data: { description: input.description ?? null },
        include: courseInclude(actor.id),
      });
      await writeAuditEvent(
        transaction,
        actor.id,
        "course.description_updated",
        "Course",
        course.id,
        {
          before: { description: existing.description },
          after: { description: course.description },
        },
      );
      return toCourse(course, actor);
    });
  }

  private async courseAccessLikeManage(actor: AuthUser, courseId: string): Promise<void> {
    const roles = (actor.roles?.length ? actor.roles : [actor.systemRole]).map((r) =>
      String(normalizeSystemRole(r as any)),
    );
    const isPrivileged = roles.some(
      (r) => r === "SYSTEM_ADMIN" || r === "ACADEMIC_REGISTRAR" || r === "ADMIN",
    );
    if (isPrivileged) {
      const course = await this.prisma.course.findUnique({
        where: { id: courseId },
        select: { id: true },
      });
      if (!course) throw new NotFoundException("Course not found.");
      return;
    }
    if (!roles.includes("INSTRUCTOR"))
      throw new ForbiddenException("You can only manage courses assigned to you.");
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        OR: [
          { instructorId: actor.id },
          { enrollments: { some: { userId: actor.id, status: "ACTIVE", role: "INSTRUCTOR" } } },
          { modules: { some: { moduleInstructors: { some: { instructorId: actor.id } } } } },
          { intake: { instructorId: actor.id } as any },
          {
            intake: {
              enrollments: { some: { userId: actor.id, status: "ACTIVE", role: "INSTRUCTOR" } },
            } as any,
          },
          {
            intake: {
              subjects: { some: { instructors: { some: { instructorId: actor.id } } } },
            } as any,
          },
        ],
      } as any,
      select: { id: true },
    });
    if (!course) throw new ForbiddenException("You can only manage courses assigned to you.");
  }
  private visibilityWhere(actor: AuthUser): Prisma.CourseWhereInput {
    const roles = (actor.roles?.length ? actor.roles : [actor.systemRole]).map(normalizeSystemRole);

    if (
      roles.some((r) =>
        ["SYSTEM_ADMIN", "ACADEMIC_REGISTRAR", "EXAM_OFFICER", "COMMAND_VIEWER"].includes(r),
      )
    ) {
      return {};
    }

    if (roles.includes("INSTRUCTOR")) {
      return {
        OR: [
          { instructorId: actor.id },
          { enrollments: { some: { userId: actor.id, status: "ACTIVE", role: "INSTRUCTOR" } } },
          { modules: { some: { moduleInstructors: { some: { instructorId: actor.id } } } } },
          { intake: { instructorId: actor.id } as any },
          {
            intake: {
              enrollments: { some: { userId: actor.id, status: "ACTIVE", role: "INSTRUCTOR" } },
            } as any,
          },
          {
            intake: {
              subjects: { some: { instructors: { some: { instructorId: actor.id } } } },
            } as any,
          },
        ],
      } as any;
    }

    return {
      OR: [
        { enrollments: { some: { userId: actor.id, status: "ACTIVE", role: "STUDENT" } } },
        {
          intake: {
            enrollments: { some: { userId: actor.id, status: "ACTIVE", role: "STUDENT" } },
          } as any,
        },
      ],
    } as any;
  }

  private async findEditableCourse(actor: AuthUser, courseId: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
    });

    if (!course) {
      throw new NotFoundException("Course not found.");
    }

    if (course.archivedAt) {
      throw new BadRequestException("Archived courses cannot be edited. Restore the course first.");
    }

    const roles = (actor.roles?.length ? actor.roles : [actor.systemRole]).map(normalizeSystemRole);
    const isAdminLike = roles.some((r) => r === "SYSTEM_ADMIN" || r === "ACADEMIC_REGISTRAR");
    if (!isAdminLike && roles.includes("INSTRUCTOR") && course.instructorId !== actor.id) {
      throw new ForbiddenException("You can only edit courses assigned to you.");
    }

    return course;
  }

  async setArchived(actor: AuthUser, courseId: string, archived: boolean): Promise<Course> {
    const roles = (actor.roles?.length ? actor.roles : [actor.systemRole]).map(normalizeSystemRole);
    if (!roles.some((r) => r === "SYSTEM_ADMIN" || r === "ACADEMIC_REGISTRAR")) {
      throw new ForbiddenException("Only authorized admin roles can archive courses.");
    }

    const existing = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!existing) {
      throw new NotFoundException("Course not found.");
    }

    return this.prisma.$transaction(async (transaction) => {
      const course = await transaction.course.update({
        where: { id: courseId },
        data: { archivedAt: archived ? new Date() : null },
        include: courseInclude(actor.id),
      });

      await writeAuditEvent(
        transaction,
        actor.id,
        archived ? "course.archived" : "course.restored",
        "Course",
        course.id,
        { code: course.code, title: course.title },
      );

      return toCourse(course, actor);
    });
  }

  private async resolveInstructorForCreate(
    actor: AuthUser,
    requestedInstructorId?: string,
  ): Promise<string> {
    const roles = (actor.roles?.length ? actor.roles : [actor.systemRole]).map(normalizeSystemRole);
    const isAdminLike = roles.some((r) => r === "SYSTEM_ADMIN" || r === "ACADEMIC_REGISTRAR");
    if (!isAdminLike && roles.includes("INSTRUCTOR")) {
      if (requestedInstructorId && requestedInstructorId !== actor.id) {
        throw new ForbiddenException("Instructors can only create courses assigned to themselves.");
      }
      return actor.id;
    }

    const instructorId = requestedInstructorId ?? actor.id;
    await this.assertInstructor(instructorId);
    return instructorId;
  }

  private async resolveInstructorForUpdate(
    actor: AuthUser,
    existing: { instructorId: string | null },
    requestedInstructorId?: string,
  ): Promise<string | null> {
    const roles = (actor.roles?.length ? actor.roles : [actor.systemRole]).map(normalizeSystemRole);
    const isAdminLike = roles.some((r) => r === "SYSTEM_ADMIN" || r === "ACADEMIC_REGISTRAR");
    if (!isAdminLike && roles.includes("INSTRUCTOR")) {
      if (requestedInstructorId && requestedInstructorId !== existing.instructorId) {
        throw new ForbiddenException("Instructors cannot reassign courses.");
      }
      return existing.instructorId;
    }

    const instructorId = requestedInstructorId ?? existing.instructorId;
    if (instructorId) {
      await this.assertInstructor(instructorId);
    }
    return instructorId;
  }

  private async assertTermExists(termId: string): Promise<void> {
    const term = await this.prisma.term.findUnique({
      where: { id: termId },
      select: { id: true },
    });

    if (!term) {
      throw new BadRequestException("Select an existing term.");
    }
  }

  private async assertInstructor(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        isActive: true,
        systemRole: true,
      },
    });

    if (!user?.isActive || user.systemRole === "STUDENT") {
      throw new BadRequestException("Select an active instructor or administrator.");
    }
  }

  private rethrowDuplicateCode(error: unknown): void {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      throw new ConflictException("A course with this code already exists in the term.");
    }
  }
}

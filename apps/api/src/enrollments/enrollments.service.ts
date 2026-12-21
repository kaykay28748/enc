import type {
  AuthUser,
  BulkEnrollmentCreateInput,
  BulkEnrollmentResult,
  CourseRole,
  CreateEnrollmentInput,
  Enrollment,
  EnrollmentCandidateList,
  EnrollmentCandidateQuery,
  EnrollmentList,
  EnrollmentListQuery,
  EnrollmentSummary,
  SystemRole,
  UpdateEnrollmentInput,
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
import { enrollmentInclude, toEnrollment } from "./enrollment.mapper.js";

@Injectable()
export class EnrollmentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CourseAccessService) private readonly courseAccess: CourseAccessService,
  ) {}

  async summary(actor: AuthUser): Promise<EnrollmentSummary> {
    const where: Prisma.EnrollmentWhereInput = {
      status: "ACTIVE",
    };

    if (actor.systemRole === "INSTRUCTOR") {
      where.course = {
        OR: [
          { instructorId: actor.id },
          {
            enrollments: {
              some: {
                userId: actor.id,
                status: "ACTIVE",
                role: "INSTRUCTOR",
              },
            },
          },
        ],
      };
    } else if (actor.systemRole === "STUDENT") {
      where.userId = actor.id;
    }

    const activeEnrollments = await this.prisma.enrollment.count({ where });

    return { activeEnrollments };
  }

  async list(
    actor: AuthUser,
    courseId: string,
    query: EnrollmentListQuery,
  ): Promise<EnrollmentList> {
    await this.courseAccess.assertCanManage(actor, courseId);

    const where: Prisma.EnrollmentWhereInput = { courseId };

    if (query.status) {
      where.status = query.status;
    }

    if (query.role) {
      where.role = query.role;
    }

    if (query.q) {
      where.user = {
        OR: [
          { displayName: { contains: query.q, mode: "insensitive" } },
          { email: { contains: query.q, mode: "insensitive" } },
        ],
      };
    }

    const [enrollments, total] = await this.prisma.$transaction([
      this.prisma.enrollment.findMany({
        where,
        include: enrollmentInclude,
        orderBy: [{ user: { displayName: "asc" } }, { user: { email: "asc" } }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.enrollment.count({ where }),
    ]);

    return {
      items: enrollments.map(toEnrollment),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async candidates(
    actor: AuthUser,
    courseId: string,
    query: EnrollmentCandidateQuery,
  ): Promise<EnrollmentCandidateList> {
    await this.courseAccess.assertCanManageEnrollments(actor, courseId);

    const where: Prisma.UserWhereInput = {
      OR: [{ isActive: true }, { accountStatus: "PENDING" }],
      enrollments: {
        none: { courseId },
      },
    };

    if (query.q) {
      where.AND = [
        {
          OR: [
            { displayName: { contains: query.q, mode: "insensitive" } },
            { email: { contains: query.q, mode: "insensitive" } },
            { serviceNumber: { contains: query.q, mode: "insensitive" } },
            { rank: { contains: query.q, mode: "insensitive" } },
          ],
        },
      ];
    }

    const users = await this.prisma.user.findMany({
      where,
      select: {
        id: true,
        displayName: true,
        email: true,
        serviceNumber: true,
        rank: true,
        systemRole: true,
      },
      orderBy: [{ serviceNumber: "asc" }, { displayName: "asc" }],
      take: 100,
    });

    return { items: users };
  }

  async create(
    actor: AuthUser,
    courseId: string,
    input: CreateEnrollmentInput,
  ): Promise<Enrollment> {
    const course = await this.courseAccess.assertCanManageEnrollments(actor, courseId);
    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: {
        id: true,
        displayName: true,
        isActive: true,
        accountStatus: true,
        systemRole: true,
      },
    });

    if (!user) {
      throw new BadRequestException("Select an active user.");
    }
    if (!user.isActive && !(user.accountStatus === "PENDING" && input.role === "STUDENT")) {
      throw new BadRequestException("Select an active user.");
    }

    this.assertRoleAllowed(input.role, user.systemRole);
    await this.assertSectionBelongsToCourse(courseId, input.sectionId);

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const enrollment = await transaction.enrollment.create({
          data: {
            courseId,
            userId: input.userId,
            sectionId: input.sectionId ?? null,
            role: input.role,
          },
          include: enrollmentInclude,
        });
        await writeAuditEvent(
          transaction,
          actor.id,
          "enrollment.created",
          "Enrollment",
          enrollment.id,
          {
            courseId,
            courseCode: course.code,
            userId: enrollment.userId,
            role: enrollment.role,
            sectionId: enrollment.sectionId,
          },
        );

        return toEnrollment(enrollment);
      });
    } catch (error) {
      this.rethrowDuplicateEnrollment(error);
      throw error;
    }
  }

  async bulkCreate(
    actor: AuthUser,
    courseId: string,
    input: BulkEnrollmentCreateInput,
  ): Promise<BulkEnrollmentResult> {
    const course = await this.courseAccess.assertCanManageEnrollments(actor, courseId);
    const userIds = [...new Set(input.items.map((item) => item.userId))];
    const [users, sections, existing] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: {
          id: true,
          displayName: true,
          isActive: true,
          accountStatus: true,
          systemRole: true,
        },
      }),
      this.prisma.section.findMany({
        where: {
          id: { in: input.items.flatMap((item) => (item.sectionId ? [item.sectionId] : [])) },
        },
        select: { id: true, name: true, capacity: true },
      }),
      this.prisma.enrollment.findMany({
        where: { courseId, userId: { in: userIds } },
        select: { userId: true },
      }),
    ]);

    const userMap = new Map(users.map((user) => [user.id, user]));
    const sectionMap = new Map(sections.map((section) => [section.id, section]));
    const existingIds = new Set(existing.map((enrollment) => enrollment.userId));
    const seenIds = new Set<string>();
    const pending: BulkEnrollmentCreateInput["items"] = [];

    for (const item of input.items) {
      const user = userMap.get(item.userId);
      if (!user) throw new BadRequestException("Every selected candidate must exist.");
      if (!user.isActive && !(user.accountStatus === "PENDING" && item.role === "STUDENT")) {
        throw new BadRequestException("Every selected candidate must be active.");
      }
      this.assertRoleAllowed(item.role, user.systemRole);
      if (item.sectionId && !sectionMap.has(item.sectionId)) {
        throw new BadRequestException("Select a section from this course.");
      }
      if (existingIds.has(item.userId) || seenIds.has(item.userId)) continue;
      seenIds.add(item.userId);
      pending.push(item);
    }

    const activeCounts = new Map<string, number>();
    for (const sectionId of new Set(
      pending.flatMap((item) => (item.sectionId ? [item.sectionId] : [])),
    )) {
      activeCounts.set(
        sectionId,
        await this.prisma.enrollment.count({ where: { courseId, sectionId, status: "ACTIVE" } }),
      );
    }
    for (const item of pending) {
      if (!item.sectionId) continue;
      const section = sectionMap.get(item.sectionId);
      if (!section?.capacity) continue;
      if ((activeCounts.get(item.sectionId) ?? 0) >= section.capacity) {
        throw new BadRequestException(`${section.name} is at capacity.`);
      }
      activeCounts.set(item.sectionId, (activeCounts.get(item.sectionId) ?? 0) + 1);
    }

    try {
      const created = await this.prisma.$transaction(async (transaction) => {
        const enrollments: BulkEnrollmentCreateInput["items"] = [];
        const createdEnrollments = [];
        for (const item of pending) {
          const enrollment = await transaction.enrollment.create({
            data: {
              courseId,
              userId: item.userId,
              sectionId: item.sectionId ?? null,
              role: item.role,
            },
            include: enrollmentInclude,
          });
          createdEnrollments.push(toEnrollment(enrollment));
          enrollments.push(item);
        }
        await writeAuditEvent(
          transaction,
          actor.id,
          "enrollment.bulk_created",
          "Course",
          courseId,
          {
            courseCode: course.code,
            requested: input.items.length,
            created: createdEnrollments.length,
            skipped: input.items.length - createdEnrollments.length,
            enrollments,
          },
        );
        return createdEnrollments;
      });

      return {
        created: created.length,
        skipped: input.items.length - created.length,
        enrollments: created,
      };
    } catch (error) {
      this.rethrowDuplicateEnrollment(error);
      throw error;
    }
  }

  async update(
    actor: AuthUser,
    courseId: string,
    enrollmentId: string,
    input: UpdateEnrollmentInput,
  ): Promise<Enrollment> {
    const course = await this.courseAccess.assertCanManageEnrollments(actor, courseId);
    const existing = await this.findEnrollment(courseId, enrollmentId);

    this.assertRoleAllowed(input.role, existing.user.systemRole);
    await this.assertSectionBelongsToCourse(courseId, input.sectionId);

    return this.prisma.$transaction(async (transaction) => {
      const enrollment = await transaction.enrollment.update({
        where: { id: enrollmentId },
        data: {
          sectionId: input.sectionId,
          role: input.role,
          status: input.status,
        },
        include: enrollmentInclude,
      });
      await writeAuditEvent(
        transaction,
        actor.id,
        "enrollment.updated",
        "Enrollment",
        enrollment.id,
        {
          courseId,
          courseCode: course.code,
          userId: enrollment.userId,
          before: {
            role: existing.role,
            status: existing.status,
            sectionId: existing.sectionId,
          },
          after: {
            role: enrollment.role,
            status: enrollment.status,
            sectionId: enrollment.sectionId,
          },
        },
      );

      return toEnrollment(enrollment);
    });
  }

  private async findEnrollment(courseId: string, enrollmentId: string) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      include: enrollmentInclude,
    });

    if (!enrollment || enrollment.courseId !== courseId) {
      throw new NotFoundException("Enrollment not found.");
    }

    return enrollment;
  }

  private async assertSectionBelongsToCourse(
    courseId: string,
    sectionId: string | null | undefined,
  ): Promise<void> {
    if (!sectionId) {
      return;
    }

    const section = await this.prisma.section.findUnique({
      where: { id: sectionId },
      select: { courseId: true },
    });

    if (!section || section.courseId !== courseId) {
      throw new BadRequestException("Select a section from this course.");
    }
  }

  private assertRoleAllowed(role: CourseRole, systemRole: SystemRole): void {
    if (role === "INSTRUCTOR" && systemRole === "STUDENT") {
      throw new BadRequestException("Students cannot be enrolled as course instructors.");
    }
  }

  private rethrowDuplicateEnrollment(error: unknown): void {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      throw new ConflictException("This user is already enrolled in the course.");
    }
  }
}

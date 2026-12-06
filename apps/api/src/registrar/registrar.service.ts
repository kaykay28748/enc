import type {
  AuthUser,
  Course,
  CreateExamScheduleInput,
  CreateIntakeEnrollmentsInput,
  CreateIntakeInput,
  CreateModuleInput,
  EligibleCandidateList,
  EligibleCandidateQuery,
  EligibleInstructorList,
  EligibleInstructorQuery,
  ExamSchedule,
  ExamScheduleList,
  Intake,
  IntakeAssignments,
  IntakeEnrollment,
  IntakeEnrollmentList,
  IntakeEnrollmentListQuery,
  IntakeList,
  IntakeListQuery,
  IntakeServiceNumberValidationList,
  RegistrarCourseCreateInput,
  RegistrarCourseSubject,
  RegistrarCourseSubjectList,
  RegistrarStudentCreateInput,
  RegistrarStudentListQuery,
  RegistrarSummary,
  ReplaceModuleInstructorsInput,
  SchedulableExamList,
  UpdateExamScheduleInput,
  UpdateIntakeEnrollmentInput,
  UpdateIntakeInput,
  UserList,
  ValidateIntakeServiceNumbersInput,
} from "@enc/contracts";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { toAuthUser } from "../auth/user.mapper.js";
import { writeAuditEvent } from "../common/audit-event.js";
import { courseInclude, toCourse } from "../courses/course.mapper.js";
import { PrismaService } from "../prisma/prisma.service.js";

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
const ACTIVE_ENROLLMENT_STATUSES = ["ENROLLED", "COMPLETED"] as const;
const overlapStatuses = ["UPCOMING", "ACTIVE"] as const;

const intakeInclude = {
  course: { select: { id: true, code: true, title: true } },
  coordinator: { select: { id: true, displayName: true } },
  enrollments: {
    where: { status: { in: [...ACTIVE_ENROLLMENT_STATUSES] } },
    select: { id: true },
  },
  moduleInstructors: { select: { instructorId: true } },
} satisfies Prisma.IntakeInclude;

const intakeEnrollmentInclude = {
  user: {
    select: {
      displayName: true,
      rank: true,
      serviceNumber: true,
      email: true,
    },
  },
} satisfies Prisma.IntakeEnrollmentInclude;

type IntakeRecord = Prisma.IntakeGetPayload<{ include: typeof intakeInclude }>;
type IntakeEnrollmentRecord = Prisma.IntakeEnrollmentGetPayload<{
  include: typeof intakeEnrollmentInclude;
}>;

function toIntake(record: IntakeRecord): Intake {
  return {
    id: record.id,
    code: record.code,
    name: record.name,
    status: record.status,
    startsAt: record.startsAt.toISOString(),
    endsAt: record.endsAt.toISOString(),
    capacity: record.capacity,
    enrollmentCount: record.enrollments.length,
    assignedInstructorsCount: new Set(
      record.moduleInstructors.map(({ instructorId }) => instructorId),
    ).size,
    course: record.course,
    coordinator: record.coordinator,
  };
}

function toIntakeEnrollment(record: IntakeEnrollmentRecord): IntakeEnrollment {
  return {
    id: record.id,
    intakeId: record.intakeId,
    userId: record.userId,
    status: record.status,
    enrolledAt: record.enrolledAt.toISOString(),
    statusReason: record.statusReason,
    candidate: record.user,
    moduleProgressPct: null,
  };
}

@Injectable()
export class RegistrarService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async listStudents(query: RegistrarStudentListQuery): Promise<UserList> {
    const where: Prisma.UserWhereInput = {
      OR: [{ systemRole: "STUDENT" }, { userRoles: { some: { role: "STUDENT" } } }],
    };
    if (query.q) {
      where.AND = [
        {
          OR: [
            { displayName: { contains: query.q, mode: "insensitive" } },
            { email: { contains: query.q, mode: "insensitive" } },
            { serviceNumber: { contains: query.q, mode: "insensitive" } },
          ],
        },
      ];
    }

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        include: { userRoles: { select: { role: true } } },
        orderBy: [{ serviceNumber: "asc" }, { displayName: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map(toAuthUser),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async registerStudent(actor: AuthUser, input: RegistrarStudentCreateInput): Promise<AuthUser> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const user = await transaction.user.create({
          data: {
            email: input.email,
            displayName: input.displayName,
            serviceNumber: input.serviceNumber,
            rank: input.rank,
            phone: input.phone ?? null,
            systemRole: "STUDENT",
            userRoles: { create: { role: "STUDENT" } },
            isActive: false,
            accountStatus: "PENDING",
            passwordHash: null,
            passwordSalt: null,
          },
          include: { userRoles: { select: { role: true } } },
        });
        await writeAuditEvent(transaction, actor, "registrar.student_registered", "User", user.id, {
          serviceNumber: user.serviceNumber,
          rank: user.rank,
          email: user.email,
          accountStatus: user.accountStatus,
        });
        return toAuthUser(user);
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new ConflictException("That email address or service number is already registered.");
      }
      throw error;
    }
  }

  async listCourseSubjects(courseId: string): Promise<RegistrarCourseSubjectList> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });
    if (!course) {
      throw new NotFoundException("Course not found.");
    }

    const subjects = await this.prisma.module.findMany({
      where: { courseId },
      select: {
        id: true,
        courseId: true,
        title: true,
        position: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { position: "asc" },
    });
    return {
      items: subjects.map((subject) => ({
        ...subject,
        createdAt: subject.createdAt.toISOString(),
        updatedAt: subject.updatedAt.toISOString(),
      })),
    };
  }

  async createPromotionalCourse(
    actor: AuthUser,
    input: RegistrarCourseCreateInput,
  ): Promise<Course> {
    const instructor = await this.prisma.user.findFirst({
      where: {
        id: input.instructorId,
        isActive: true,
        accountStatus: "ACTIVE",
        OR: [{ systemRole: "INSTRUCTOR" }, { userRoles: { some: { role: "INSTRUCTOR" } } }],
      },
      select: { id: true },
    });
    if (!instructor) {
      throw new BadRequestException("Select an active instructor as the course lead.");
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const trainingPeriod = await transaction.term.create({
          data: {
            name: input.trainingPeriod.name,
            startsAt: new Date(input.trainingPeriod.startsAt),
            endsAt: new Date(input.trainingPeriod.endsAt),
          },
        });
        const course = await transaction.course.create({
          data: {
            termId: trainingPeriod.id,
            code: input.code,
            title: input.title,
            description: input.description ?? null,
            isPromotional: true,
            instructorId: instructor.id,
          },
          include: courseInclude(actor.id),
        });

        await writeAuditEvent(transaction, actor, "term.created", "Term", trainingPeriod.id, {
          name: trainingPeriod.name,
          startsAt: trainingPeriod.startsAt.toISOString(),
          endsAt: trainingPeriod.endsAt.toISOString(),
        });
        await writeAuditEvent(transaction, actor, "course.created", "Course", course.id, {
          termId: course.termId,
          code: course.code,
          title: course.title,
          instructorId: course.instructorId,
        });

        return toCourse(course, actor);
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new ConflictException(
          "A promotional course with that code or training-period name already exists.",
        );
      }
      throw error;
    }
  }

  async createCourseSubject(
    actor: AuthUser,
    courseId: string,
    input: CreateModuleInput,
  ): Promise<RegistrarCourseSubject> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, code: true, archivedAt: true },
    });
    if (!course) {
      throw new NotFoundException("Course not found.");
    }
    if (course.archivedAt) {
      throw new BadRequestException("Archived courses cannot be changed.");
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const last = await transaction.module.findFirst({
          where: { courseId },
          orderBy: { position: "desc" },
          select: { position: true },
        });
        const subject = await transaction.module.create({
          data: {
            courseId,
            title: input.title,
            position: (last?.position ?? -1) + 1,
          },
          select: {
            id: true,
            courseId: true,
            title: true,
            position: true,
            createdAt: true,
            updatedAt: true,
          },
        });
        await writeAuditEvent(
          transaction,
          actor,
          "registrar.course_subject_created",
          "Module",
          subject.id,
          { courseId, courseCode: course.code, title: subject.title, position: subject.position },
        );
        return {
          ...subject,
          createdAt: subject.createdAt.toISOString(),
          updatedAt: subject.updatedAt.toISOString(),
        };
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new ConflictException("The course structure changed. Refresh and retry.");
      }
      throw error;
    }
  }

  async eligibleInstructors(query: EligibleInstructorQuery): Promise<EligibleInstructorList> {
    const where: Prisma.UserWhereInput = {
      isActive: true,
      OR: [{ systemRole: "INSTRUCTOR" }, { userRoles: { some: { role: "INSTRUCTOR" } } }],
    };
    if (query.q) {
      where.AND = [
        {
          OR: [
            { displayName: { contains: query.q, mode: "insensitive" } },
            { serviceNumber: { contains: query.q, mode: "insensitive" } },
          ],
        },
      ];
    }

    const instructors = await this.prisma.user.findMany({
      where,
      select: {
        id: true,
        displayName: true,
        rank: true,
        serviceNumber: true,
        _count: {
          select: {
            assignedModules: { where: { intake: { status: "ACTIVE" } } },
          },
        },
      },
      orderBy: [{ displayName: "asc" }, { serviceNumber: "asc" }],
      take: 50,
    });

    return {
      items: instructors.map((instructor) => ({
        id: instructor.id,
        displayName: instructor.displayName,
        rank: instructor.rank,
        serviceNumber: instructor.serviceNumber,
        activeModuleCount: instructor._count.assignedModules,
      })),
    };
  }

  async summary(): Promise<RegistrarSummary> {
    const now = new Date();
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const [activeIntakeCount, activeIntakes, pendingCandidateCount, modules, schedules] =
      await Promise.all([
        this.prisma.intake.count({ where: { status: "ACTIVE" } }),
        this.prisma.intake.findMany({
          where: { status: "ACTIVE" },
          include: intakeInclude,
          orderBy: { startsAt: "asc" },
        }),
        this.prisma.user.count({
          where: {
            isActive: true,
            OR: [{ systemRole: "STUDENT" }, { userRoles: { some: { role: "STUDENT" } } }],
            intakeEnrollments: {
              none: {
                status: "ENROLLED",
                intake: { status: "ACTIVE" },
              },
            },
          },
        }),
        this.prisma.module.findMany({
          where: { course: { intakes: { some: { status: "ACTIVE" } } } },
          select: {
            courseId: true,
            instructorAssignments: {
              where: { intake: { status: "ACTIVE" } },
              select: { intakeId: true },
            },
          },
        }),
        this.listExamSchedules(),
      ]);

    const modulesMissingInstructors = activeIntakes.reduce(
      (missingCount, intake) =>
        missingCount +
        modules.filter(
          (module) =>
            module.courseId === intake.courseId &&
            !module.instructorAssignments.some(
              ({ intakeId: assignmentIntakeId }) => assignmentIntakeId === intake.id,
            ),
        ).length,
      0,
    );
    const upcomingExams = schedules.items.filter((schedule) => {
      const startAt = new Date(schedule.startAt);
      return schedule.intake.status !== "ARCHIVED" && startAt >= now && startAt <= nextWeek;
    });

    return {
      activeIntakeCount,
      enrolledCandidateCount: activeIntakes.reduce(
        (total, intake) => total + intake.enrollments.length,
        0,
      ),
      pendingCandidateCount,
      modulesMissingInstructors,
      examsNext7Days: {
        total: upcomingExams.length,
        approvedLocked: upcomingExams.filter(({ lockStatus }) => lockStatus === "APPROVED_LOCKED")
          .length,
      },
      activeIntakes: activeIntakes.slice(0, 6).map(toIntake),
      upcomingExams: upcomingExams.slice(0, 6),
    };
  }

  async listIntakes(query: IntakeListQuery): Promise<IntakeList> {
    const where: Prisma.IntakeWhereInput = {};
    if (query.status) {
      where.status = query.status;
    }
    if (query.courseTrack) {
      where.course = { code: { contains: query.courseTrack, mode: "insensitive" } };
    }
    if (query.q) {
      where.OR = [
        { code: { contains: query.q, mode: "insensitive" } },
        { name: { contains: query.q, mode: "insensitive" } },
        { course: { code: { contains: query.q, mode: "insensitive" } } },
      ];
    }

    const [intakes, total] = await this.prisma.$transaction([
      this.prisma.intake.findMany({
        where,
        include: intakeInclude,
        orderBy: [{ startsAt: "desc" }, { code: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.intake.count({ where }),
    ]);

    return {
      items: intakes.map(toIntake),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async createIntake(actor: AuthUser, input: CreateIntakeInput): Promise<Intake> {
    await this.assertCourseAvailable(input.courseId);
    await this.assertCoordinatorAvailable(input.coordinatorId);

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const intake = await transaction.intake.create({
          data: {
            code: input.code.toUpperCase(),
            name: input.name,
            courseId: input.courseId,
            coordinatorId: input.coordinatorId ?? null,
            startsAt: new Date(input.startsAt),
            endsAt: new Date(input.endsAt),
            capacity: input.capacity,
          },
          include: intakeInclude,
        });
        await writeAuditEvent(transaction, actor, "registrar.intake_created", "Intake", intake.id, {
          code: intake.code,
          name: intake.name,
          courseId: intake.courseId,
          startsAt: intake.startsAt.toISOString(),
          endsAt: intake.endsAt.toISOString(),
          capacity: intake.capacity,
          coordinatorId: intake.coordinatorId,
        });
        return toIntake(intake);
      });
    } catch (error) {
      this.rethrowDuplicateIntakeCode(error);
      throw error;
    }
  }

  async updateIntake(actor: AuthUser, intakeId: string, input: UpdateIntakeInput): Promise<Intake> {
    const existing = await this.prisma.intake.findUnique({
      where: { id: intakeId },
      include: intakeInclude,
    });
    if (!existing) {
      throw new NotFoundException("Intake not found.");
    }
    this.assertNotArchived(existing.status);

    const startsAt = input.startsAt ? new Date(input.startsAt) : existing.startsAt;
    const endsAt = input.endsAt ? new Date(input.endsAt) : existing.endsAt;
    if (endsAt <= startsAt) {
      throw new BadRequestException("End date must be after start date.");
    }

    if (input.courseId && input.courseId !== existing.courseId) {
      const [enrollmentCount, assignmentCount, scheduleCount] = await Promise.all([
        this.prisma.intakeEnrollment.count({ where: { intakeId } }),
        this.prisma.intakeModuleInstructor.count({ where: { intakeId } }),
        this.prisma.examSchedule.count({ where: { intakeId } }),
      ]);
      if (enrollmentCount + assignmentCount + scheduleCount > 0) {
        throw new ConflictException(
          "The course track cannot change after candidates, instructors, or exams are attached.",
        );
      }
      await this.assertCourseAvailable(input.courseId);
    }
    await this.assertCoordinatorAvailable(input.coordinatorId);

    if (input.capacity !== undefined) {
      const occupied = await this.prisma.intakeEnrollment.count({
        where: { intakeId, status: { in: [...ACTIVE_ENROLLMENT_STATUSES] } },
      });
      if (input.capacity < occupied) {
        throw new ConflictException("Capacity cannot be lower than the current enrolled count.");
      }
    }

    if (input.status && input.status !== existing.status) {
      const validNextStatus = existing.status === "UPCOMING" ? "ACTIVE" : "COMPLETED";
      if (input.status !== validNextStatus || existing.status === "COMPLETED") {
        throw new BadRequestException("Intake status must advance UPCOMING → ACTIVE → COMPLETED.");
      }
      if (input.status === "COMPLETED") {
        const openWindows = await this.prisma.examSchedule.count({
          where: { intakeId, endAt: { gt: new Date() } },
        });
        if (openWindows > 0) {
          throw new ConflictException(
            "The intake cannot be completed while exam windows remain open.",
          );
        }
      }
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const current = await transaction.intake.findUnique({
          where: { id: intakeId },
          select: { status: true },
        });
        if (!current) {
          throw new NotFoundException("Intake not found.");
        }
        this.assertNotArchived(current.status);

        const intake = await transaction.intake.update({
          where: { id: intakeId },
          data: {
            ...(input.code !== undefined ? { code: input.code.toUpperCase() } : {}),
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.courseId !== undefined ? { courseId: input.courseId } : {}),
            ...(input.coordinatorId !== undefined ? { coordinatorId: input.coordinatorId } : {}),
            ...(input.startsAt !== undefined ? { startsAt } : {}),
            ...(input.endsAt !== undefined ? { endsAt } : {}),
            ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
            ...(input.status !== undefined ? { status: input.status } : {}),
          },
          include: intakeInclude,
        });
        await writeAuditEvent(transaction, actor, "registrar.intake_updated", "Intake", intake.id, {
          before: {
            code: existing.code,
            name: existing.name,
            courseId: existing.courseId,
            status: existing.status,
            startsAt: existing.startsAt.toISOString(),
            endsAt: existing.endsAt.toISOString(),
            capacity: existing.capacity,
            coordinatorId: existing.coordinatorId,
          },
          after: {
            code: intake.code,
            name: intake.name,
            courseId: intake.courseId,
            status: intake.status,
            startsAt: intake.startsAt.toISOString(),
            endsAt: intake.endsAt.toISOString(),
            capacity: intake.capacity,
            coordinatorId: intake.coordinatorId,
          },
        });
        return toIntake(intake);
      });
    } catch (error) {
      this.rethrowDuplicateIntakeCode(error);
      throw error;
    }
  }

  async listIntakeEnrollments(
    intakeId: string,
    query: IntakeEnrollmentListQuery,
  ): Promise<IntakeEnrollmentList> {
    await this.findIntake(intakeId);
    const where: Prisma.IntakeEnrollmentWhereInput = { intakeId };
    if (query.status) {
      where.status = query.status;
    }
    if (query.q) {
      where.user = {
        OR: [
          { displayName: { contains: query.q, mode: "insensitive" } },
          { email: { contains: query.q, mode: "insensitive" } },
          { serviceNumber: { contains: query.q, mode: "insensitive" } },
        ],
      };
    }
    const [enrollments, total] = await this.prisma.$transaction([
      this.prisma.intakeEnrollment.findMany({
        where,
        include: intakeEnrollmentInclude,
        orderBy: [{ user: { displayName: "asc" } }, { enrolledAt: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.intakeEnrollment.count({ where }),
    ]);
    return {
      items: enrollments.map(toIntakeEnrollment),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async eligibleCandidates(
    intakeId: string,
    query: EligibleCandidateQuery,
  ): Promise<EligibleCandidateList> {
    const intake = await this.findIntake(intakeId);
    if (intake.status === "ARCHIVED") {
      return { items: [] };
    }

    const filters: Prisma.UserWhereInput[] = [
      { OR: [{ isActive: true }, { accountStatus: "PENDING" }] },
      { OR: [{ systemRole: "STUDENT" }, { userRoles: { some: { role: "STUDENT" } } }] },
    ];
    if (query.q) {
      filters.push({
        OR: [
          { displayName: { contains: query.q, mode: "insensitive" } },
          { email: { contains: query.q, mode: "insensitive" } },
          { serviceNumber: { contains: query.q, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.UserWhereInput = {
      AND: filters,
      intakeEnrollments: {
        none: {
          OR: [
            { intakeId },
            {
              status: "ENROLLED",
              intake: {
                status: { in: [...overlapStatuses] },
                startsAt: { lt: intake.endsAt },
                endsAt: { gt: intake.startsAt },
              },
            },
          ],
        },
      },
    };
    const users = await this.prisma.user.findMany({
      where,
      select: {
        id: true,
        displayName: true,
        rank: true,
        serviceNumber: true,
        email: true,
      },
      orderBy: [{ displayName: "asc" }, { serviceNumber: "asc" }],
      take: 50,
    });
    return { items: users };
  }

  async validateEnrollmentImport(
    intakeId: string,
    input: ValidateIntakeServiceNumbersInput,
  ): Promise<IntakeServiceNumberValidationList> {
    const intake = await this.findIntake(intakeId);
    this.assertIntakeAcceptsEnrollments(intake.status);

    const uniqueServiceNumbers = [
      ...new Set(input.serviceNumbers.map((serviceNumber) => serviceNumber.toUpperCase())),
    ];
    const [users, occupied] = await Promise.all([
      this.prisma.user.findMany({
        where: {
          serviceNumber: { in: uniqueServiceNumbers, mode: "insensitive" },
        },
        select: {
          id: true,
          displayName: true,
          rank: true,
          serviceNumber: true,
          isActive: true,
          accountStatus: true,
          systemRole: true,
          userRoles: { select: { role: true } },
          intakeEnrollments: {
            select: {
              intakeId: true,
              status: true,
              intake: {
                select: {
                  status: true,
                  startsAt: true,
                  endsAt: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.intakeEnrollment.count({
        where: { intakeId, status: { in: [...ACTIVE_ENROLLMENT_STATUSES] } },
      }),
    ]);

    const userEntries: Array<[string, (typeof users)[number]]> = [];
    for (const user of users) {
      if (user.serviceNumber) {
        userEntries.push([user.serviceNumber.toUpperCase(), user]);
      }
    }
    const usersByServiceNumber = new Map(userEntries);
    const seen = new Set<string>();
    let remainingCapacity = Math.max(intake.capacity - occupied, 0);

    const items = input.serviceNumbers.map((serviceNumber) => {
      const normalized = serviceNumber.toUpperCase();
      const user = usersByServiceNumber.get(normalized);
      let reason: string | null = null;
      if (seen.has(normalized)) {
        reason = "Duplicate service number in this file.";
      } else if (!user) {
        reason = "No candidate account matches this service number.";
      } else if (!user.isActive && user.accountStatus !== "PENDING") {
        reason = "Candidate account is inactive.";
      } else if (
        user.systemRole !== "STUDENT" &&
        !user.userRoles.some(({ role }) => role === "STUDENT")
      ) {
        reason = "This account is not a candidate.";
      } else if (
        user.intakeEnrollments.some(({ intakeId: currentIntakeId }) => currentIntakeId === intakeId)
      ) {
        reason = "Candidate already has a record in this intake.";
      } else if (
        user.intakeEnrollments.some(
          (enrollment) =>
            enrollment.status === "ENROLLED" &&
            overlapStatuses.some((status) => status === enrollment.intake.status) &&
            enrollment.intake.startsAt < intake.endsAt &&
            enrollment.intake.endsAt > intake.startsAt,
        )
      ) {
        reason = "Candidate is enrolled in another overlapping intake.";
      } else if (remainingCapacity <= 0) {
        reason = "Intake capacity would be exceeded.";
      } else {
        remainingCapacity -= 1;
      }
      seen.add(normalized);

      return {
        serviceNumber,
        valid: reason === null,
        reason,
        candidate:
          user &&
          (user.systemRole === "STUDENT" || user.userRoles.some(({ role }) => role === "STUDENT"))
            ? {
                id: user.id,
                displayName: user.displayName,
                rank: user.rank,
                serviceNumber: user.serviceNumber,
              }
            : null,
      };
    });

    return { items };
  }

  async schedulableExams(intakeId: string): Promise<SchedulableExamList> {
    const intake = await this.findIntake(intakeId);
    const exams = await this.prisma.assessment.findMany({
      where: {
        courseId: intake.courseId,
        examSchedules: { none: { intakeId } },
      },
      select: { id: true, title: true, status: true, timeLimitMinutes: true },
      orderBy: { title: "asc" },
    });
    return { items: exams };
  }

  async createExamSchedule(
    actor: AuthUser,
    intakeId: string,
    input: CreateExamScheduleInput,
  ): Promise<ExamSchedule> {
    const intake = await this.findIntake(intakeId);
    this.assertNotArchived(intake.status);
    const assessment = await this.prisma.assessment.findUnique({
      where: { id: input.assessmentId },
      select: { id: true, courseId: true },
    });
    if (!assessment) {
      throw new NotFoundException("Assessment not found.");
    }
    if (assessment.courseId !== intake.courseId) {
      throw new BadRequestException("Select an assessment belonging to this intake's course.");
    }

    try {
      const schedule = await this.prisma.$transaction(async (transaction) => {
        const currentIntake = await transaction.intake.findUnique({
          where: { id: intakeId },
          select: { status: true },
        });
        if (!currentIntake) {
          throw new NotFoundException("Intake not found.");
        }
        this.assertNotArchived(currentIntake.status);

        const created = await transaction.examSchedule.create({
          data: {
            intakeId,
            assessmentId: input.assessmentId,
            startAt: new Date(input.startAt),
            endAt: new Date(input.endAt),
            durationMinutes: input.durationMinutes,
            venue: input.venue,
          },
        });
        await writeAuditEvent(
          transaction,
          actor,
          "registrar.exam_schedule_created",
          "ExamSchedule",
          created.id,
          {
            intakeId,
            assessmentId: input.assessmentId,
            startAt: created.startAt.toISOString(),
            endAt: created.endAt.toISOString(),
            durationMinutes: created.durationMinutes,
            venue: created.venue,
          },
        );
        return created;
      });
      const schedules = await this.listExamSchedules();
      const created = schedules.items.find(({ id }) => id === schedule.id);
      if (!created) {
        throw new NotFoundException("Exam schedule not found after creation.");
      }
      return created;
    } catch (error) {
      this.rethrowDuplicateExamSchedule(error);
      throw error;
    }
  }

  async enrollCandidates(
    actor: AuthUser,
    intakeId: string,
    input: CreateIntakeEnrollmentsInput,
  ): Promise<IntakeEnrollment[]> {
    const intake = await this.findIntake(intakeId);
    this.assertIntakeAcceptsEnrollments(intake.status);

    const references = input.candidateIds.length + input.serviceNumbers.length;
    const orFilters: Prisma.UserWhereInput[] = [];
    if (input.candidateIds.length > 0) {
      orFilters.push({ id: { in: input.candidateIds } });
    }
    if (input.serviceNumbers.length > 0) {
      orFilters.push({
        serviceNumber: {
          in: input.serviceNumbers.map((serviceNumber) => serviceNumber.toUpperCase()),
          mode: "insensitive",
        },
      });
    }
    const users = await this.prisma.user.findMany({
      where: {
        AND: [
          { OR: [{ isActive: true }, { accountStatus: "PENDING" }] },
          { OR: [{ systemRole: "STUDENT" }, { userRoles: { some: { role: "STUDENT" } } }] },
          { OR: orFilters },
          {
            intakeEnrollments: {
              none: {
                OR: [
                  { intakeId },
                  {
                    status: "ENROLLED",
                    intake: {
                      status: { in: [...overlapStatuses] },
                      startsAt: { lt: intake.endsAt },
                      endsAt: { gt: intake.startsAt },
                    },
                  },
                ],
              },
            },
          },
        ],
      },
      select: { id: true, serviceNumber: true },
    });
    if (users.length !== references) {
      throw new BadRequestException(
        "Each reference must identify a unique active student eligible for this intake.",
      );
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const currentIntake = await transaction.intake.findUnique({
          where: { id: intakeId },
          select: { status: true, capacity: true },
        });
        if (!currentIntake) {
          throw new NotFoundException("Intake not found.");
        }
        this.assertIntakeAcceptsEnrollments(currentIntake.status);

        const occupied = await transaction.intakeEnrollment.count({
          where: { intakeId, status: { in: [...ACTIVE_ENROLLMENT_STATUSES] } },
        });
        if (occupied + users.length > currentIntake.capacity) {
          throw new ConflictException("The intake does not have enough remaining capacity.");
        }

        const results: IntakeEnrollment[] = [];
        for (const user of users) {
          const enrollment = await transaction.intakeEnrollment.create({
            data: { intakeId, userId: user.id },
            include: intakeEnrollmentInclude,
          });
          await writeAuditEvent(
            transaction,
            actor,
            "registrar.candidate_enrolled",
            "IntakeEnrollment",
            enrollment.id,
            { intakeId, userId: user.id },
          );
          results.push(toIntakeEnrollment(enrollment));
        }
        return results;
      });
    } catch (error) {
      this.rethrowDuplicateIntakeEnrollment(error);
      throw error;
    }
  }

  async updateIntakeEnrollment(
    actor: AuthUser,
    enrollmentId: string,
    input: UpdateIntakeEnrollmentInput,
  ): Promise<IntakeEnrollment> {
    const existing = await this.prisma.intakeEnrollment.findUnique({
      where: { id: enrollmentId },
      include: { ...intakeEnrollmentInclude, intake: true },
    });
    if (!existing) {
      throw new NotFoundException("Intake enrollment not found.");
    }
    this.assertNotArchived(existing.intake.status);

    const targetIntake = input.targetIntakeId
      ? await this.findIntake(input.targetIntakeId)
      : undefined;
    if (targetIntake) {
      if (targetIntake.id === existing.intakeId) {
        throw new BadRequestException("Select a different intake for transfer.");
      }
      this.assertIntakeAcceptsEnrollments(targetIntake.status);
      const existingTargetEnrollment = await this.prisma.intakeEnrollment.findUnique({
        where: { intakeId_userId: { intakeId: targetIntake.id, userId: existing.userId } },
        select: { id: true },
      });
      if (existingTargetEnrollment) {
        throw new ConflictException("The candidate already has a record in the target intake.");
      }
      const overlappingEnrollment = await this.prisma.intakeEnrollment.findFirst({
        where: {
          userId: existing.userId,
          id: { not: enrollmentId },
          status: "ENROLLED",
          intake: {
            status: { in: [...overlapStatuses] },
            startsAt: { lt: targetIntake.endsAt },
            endsAt: { gt: targetIntake.startsAt },
          },
        },
        select: { id: true },
      });
      if (overlappingEnrollment) {
        throw new ConflictException("The candidate is enrolled in another overlapping intake.");
      }
      const occupied = await this.prisma.intakeEnrollment.count({
        where: { intakeId: targetIntake.id, status: { in: [...ACTIVE_ENROLLMENT_STATUSES] } },
      });
      if (occupied >= targetIntake.capacity) {
        throw new ConflictException("The target intake is at capacity.");
      }
    }

    if (input.status && input.status !== existing.status) {
      const allowed: Record<string, readonly string[]> = {
        ENROLLED: ["DEFERRED", "WITHDRAWN", "COMPLETED"],
        DEFERRED: ["ENROLLED", "WITHDRAWN"],
        WITHDRAWN: [],
        COMPLETED: [],
      };
      if (!allowed[existing.status].includes(input.status)) {
        throw new BadRequestException("This enrollment status transition is not allowed.");
      }
    }
    if (input.status === existing.status && !targetIntake) {
      return toIntakeEnrollment(existing);
    }

    return this.prisma.$transaction(async (transaction) => {
      const current = await transaction.intakeEnrollment.findUnique({
        where: { id: enrollmentId },
        include: { intake: true },
      });
      if (!current) {
        throw new NotFoundException("Intake enrollment not found.");
      }
      this.assertNotArchived(current.intake.status);

      if (targetIntake) {
        const target = await transaction.intake.findUnique({
          where: { id: targetIntake.id },
          select: { status: true, capacity: true },
        });
        if (!target) {
          throw new NotFoundException("Target intake not found.");
        }
        this.assertIntakeAcceptsEnrollments(target.status);
        const occupied = await transaction.intakeEnrollment.count({
          where: {
            intakeId: targetIntake.id,
            status: { in: [...ACTIVE_ENROLLMENT_STATUSES] },
          },
        });
        if (occupied >= target.capacity) {
          throw new ConflictException("The target intake is at capacity.");
        }
      }

      const enrollment = await transaction.intakeEnrollment.update({
        where: { id: enrollmentId },
        data: {
          ...(targetIntake ? { intakeId: targetIntake.id, status: "ENROLLED" } : {}),
          ...(input.status ? { status: input.status } : {}),
          statusReason: input.reason ?? null,
        },
        include: intakeEnrollmentInclude,
      });
      await writeAuditEvent(
        transaction,
        actor,
        targetIntake ? "registrar.candidate_transferred" : "registrar.enrollment_status_changed",
        "IntakeEnrollment",
        enrollment.id,
        {
          before: {
            intakeId: current.intakeId,
            status: current.status,
          },
          after: {
            intakeId: enrollment.intakeId,
            status: enrollment.status,
          },
          reason: input.reason ?? null,
        },
      );
      return toIntakeEnrollment(enrollment);
    });
  }

  async listIntakeAssignments(intakeId: string): Promise<IntakeAssignments> {
    const intake = await this.findIntake(intakeId);
    const modules = await this.prisma.module.findMany({
      where: { courseId: intake.courseId },
      orderBy: { position: "asc" },
      select: {
        id: true,
        title: true,
        position: true,
        instructorAssignments: {
          where: { intakeId },
          orderBy: { createdAt: "asc" },
          select: {
            instructor: {
              select: {
                id: true,
                displayName: true,
                rank: true,
                serviceNumber: true,
              },
            },
          },
        },
      },
    });

    return {
      intake: {
        id: intake.id,
        code: intake.code,
        name: intake.name,
        status: intake.status,
        course: intake.course,
      },
      modules: modules.map((module) => ({
        id: module.id,
        title: module.title,
        position: module.position,
        instructors: module.instructorAssignments.map(({ instructor }) => instructor),
      })),
    };
  }

  async replaceModuleInstructors(
    actor: AuthUser,
    intakeId: string,
    moduleId: string,
    input: ReplaceModuleInstructorsInput,
  ): Promise<IntakeAssignments> {
    const intake = await this.findIntake(intakeId);
    this.assertNotArchived(intake.status);

    const module = await this.prisma.module.findFirst({
      where: { id: moduleId, courseId: intake.courseId },
      select: { id: true },
    });
    if (!module) {
      throw new NotFoundException("Module not found in this intake's course.");
    }

    if (input.instructorIds.length > 0) {
      const instructors = await this.prisma.user.findMany({
        where: {
          id: { in: input.instructorIds },
          isActive: true,
          OR: [{ systemRole: "INSTRUCTOR" }, { userRoles: { some: { role: "INSTRUCTOR" } } }],
        },
        select: { id: true },
      });
      if (instructors.length !== input.instructorIds.length) {
        throw new BadRequestException("Each assigned user must be an active instructor.");
      }
    }

    await this.prisma.$transaction(async (transaction) => {
      const currentIntake = await transaction.intake.findUnique({
        where: { id: intakeId },
        select: { status: true },
      });
      if (!currentIntake) {
        throw new NotFoundException("Intake not found.");
      }
      this.assertNotArchived(currentIntake.status);

      const current = await transaction.intakeModuleInstructor.findMany({
        where: { intakeId, moduleId },
        select: { instructorId: true },
      });
      const before = current.map(({ instructorId }) => instructorId).sort();
      const after = [...input.instructorIds].sort();
      if (before.length === after.length && before.every((id, index) => id === after[index])) {
        return;
      }

      await transaction.intakeModuleInstructor.deleteMany({ where: { intakeId, moduleId } });
      if (input.instructorIds.length > 0) {
        await transaction.intakeModuleInstructor.createMany({
          data: input.instructorIds.map((instructorId) => ({
            intakeId,
            moduleId,
            instructorId,
          })),
        });
      }

      await writeAuditEvent(
        transaction,
        actor,
        "registrar.module_instructors_replaced",
        "Module",
        moduleId,
        { intakeId, before, after },
      );
    });

    return this.listIntakeAssignments(intakeId);
  }

  async listExamSchedules(): Promise<ExamScheduleList> {
    const schedules = await this.prisma.examSchedule.findMany({
      include: {
        intake: {
          select: {
            id: true,
            code: true,
            name: true,
            status: true,
            course: { select: { code: true, title: true } },
          },
        },
        assessment: {
          select: {
            id: true,
            title: true,
            course: { select: { code: true, title: true } },
          },
        },
      },
      orderBy: [{ startAt: "asc" }, { id: "asc" }],
    });

    return {
      items: schedules.map((schedule) => {
        const conflictsWith = schedules
          .filter(
            (other) =>
              other.id !== schedule.id &&
              other.intakeId === schedule.intakeId &&
              other.startAt.getTime() <= schedule.endAt.getTime() + FOUR_HOURS_MS &&
              other.endAt.getTime() >= schedule.startAt.getTime() - FOUR_HOURS_MS,
          )
          .map(({ id }) => id);

        return this.toExamSchedule(schedule, conflictsWith);
      }),
    };
  }

  async updateExamSchedule(
    actor: AuthUser,
    examId: string,
    input: UpdateExamScheduleInput,
  ): Promise<ExamSchedule> {
    const existing = await this.prisma.examSchedule.findUnique({
      where: { id: examId },
      select: {
        id: true,
        startAt: true,
        endAt: true,
        durationMinutes: true,
        venue: true,
        lockStatus: true,
        intake: { select: { id: true, status: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException("Exam schedule not found.");
    }
    this.assertNotArchived(existing.intake.status);

    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    const hasChanged =
      existing.startAt.getTime() !== startAt.getTime() ||
      existing.endAt.getTime() !== endAt.getTime() ||
      existing.durationMinutes !== input.durationMinutes ||
      existing.venue !== input.venue;

    if (hasChanged) {
      await this.prisma.$transaction(async (transaction) => {
        const current = await transaction.examSchedule.findUnique({
          where: { id: examId },
          select: {
            id: true,
            startAt: true,
            endAt: true,
            durationMinutes: true,
            venue: true,
            lockStatus: true,
            intake: { select: { id: true, status: true } },
          },
        });
        if (!current) {
          throw new NotFoundException("Exam schedule not found.");
        }
        this.assertNotArchived(current.intake.status);

        const startsWithinTwoHours =
          current.startAt.getTime() >= Date.now() &&
          current.startAt.getTime() - Date.now() <= TWO_HOURS_MS;
        if (
          current.lockStatus === "APPROVED_LOCKED" &&
          startsWithinTwoHours &&
          !input.reason?.trim()
        ) {
          throw new BadRequestException(
            "A reason is required to reschedule a locked exam within two hours of its start.",
          );
        }

        await transaction.examSchedule.update({
          where: { id: examId },
          data: { startAt, endAt, durationMinutes: input.durationMinutes, venue: input.venue },
        });
        await writeAuditEvent(
          transaction,
          actor,
          "registrar.exam_schedule_updated",
          "ExamSchedule",
          examId,
          {
            intakeId: current.intake.id,
            before: {
              startAt: current.startAt.toISOString(),
              endAt: current.endAt.toISOString(),
              durationMinutes: current.durationMinutes,
              venue: current.venue,
            },
            after: {
              startAt: startAt.toISOString(),
              endAt: endAt.toISOString(),
              durationMinutes: input.durationMinutes,
              venue: input.venue,
            },
            reason: input.reason ?? null,
          },
        );
      });
    }

    const result = await this.listExamSchedules();
    const updated = result.items.find(({ id }) => id === examId);
    if (!updated) {
      throw new NotFoundException("Exam schedule not found.");
    }
    return updated;
  }

  private async assertCourseAvailable(courseId: string): Promise<void> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, archivedAt: true },
    });
    if (!course) {
      throw new BadRequestException("Select an existing course track.");
    }
    if (course.archivedAt) {
      throw new ConflictException("An archived course cannot be assigned to an intake.");
    }
  }

  private async assertCoordinatorAvailable(coordinatorId?: string | null): Promise<void> {
    if (!coordinatorId) {
      return;
    }
    const coordinator = await this.prisma.user.findUnique({
      where: { id: coordinatorId },
      select: {
        isActive: true,
        systemRole: true,
        userRoles: { select: { role: true } },
      },
    });
    if (
      !coordinator?.isActive ||
      (coordinator.systemRole !== "ACADEMIC_REGISTRAR" &&
        !coordinator.userRoles.some(({ role }) => role === "ACADEMIC_REGISTRAR"))
    ) {
      throw new BadRequestException("Select an active academic registrar as coordinator.");
    }
  }

  private assertIntakeAcceptsEnrollments(status: string): void {
    if (status === "ARCHIVED") {
      throw new ConflictException("This intake is archived and read-only.");
    }
    if (status !== "UPCOMING" && status !== "ACTIVE") {
      throw new ConflictException("Candidates can only be enrolled in upcoming or active intakes.");
    }
  }

  private rethrowDuplicateIntakeCode(error: unknown): void {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      throw new ConflictException("An intake with this code already exists.");
    }
  }

  private rethrowDuplicateIntakeEnrollment(error: unknown): void {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      throw new ConflictException("One or more candidates are already enrolled in this intake.");
    }
  }

  private rethrowDuplicateExamSchedule(error: unknown): void {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      throw new ConflictException("This assessment already has a schedule for the intake.");
    }
  }

  private async findIntake(intakeId: string) {
    const intake = await this.prisma.intake.findUnique({
      where: { id: intakeId },
      select: {
        id: true,
        courseId: true,
        code: true,
        name: true,
        status: true,
        startsAt: true,
        endsAt: true,
        capacity: true,
        course: { select: { id: true, code: true, title: true } },
      },
    });
    if (!intake) {
      throw new NotFoundException("Intake not found.");
    }
    return intake;
  }

  private assertNotArchived(status: string): void {
    if (status === "ARCHIVED") {
      throw new ConflictException("This intake is archived and read-only.");
    }
  }

  private toExamSchedule(
    schedule: {
      id: string;
      assessmentId: string;
      startAt: Date;
      endAt: Date;
      durationMinutes: number;
      venue: string;
      lockStatus: "DRAFT" | "APPROVED_LOCKED";
      intake: {
        id: string;
        code: string;
        name: string;
        status: "UPCOMING" | "ACTIVE" | "COMPLETED" | "ARCHIVED";
      };
      assessment: {
        title: string;
        course: { code: string; title: string };
      };
    },
    conflictsWith: string[],
  ): ExamSchedule {
    return {
      id: schedule.id,
      assessmentId: schedule.assessmentId,
      examTitle: schedule.assessment.title,
      intake: schedule.intake,
      course: schedule.assessment.course,
      startAt: schedule.startAt.toISOString(),
      endAt: schedule.endAt.toISOString(),
      durationMinutes: schedule.durationMinutes,
      venue: schedule.venue,
      lockStatus: schedule.lockStatus,
      hasConflict: conflictsWith.length > 0,
      conflictsWith,
    };
  }
}

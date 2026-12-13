import type {
  AuthUser,
  Course,
  CourseAssignments,
  CreateExamScheduleInput,
  CreateModuleInput,
  EligibleInstructorList,
  EligibleInstructorQuery,
  ExamSchedule,
  ExamScheduleList,
  RegistrarCourseCreateInput,
  RegistrarCourseSubject,
  RegistrarCourseSubjectList,
  RegistrarIntakeCreateInput,
  RegistrarStudentCreateInput,
  RegistrarStudentListQuery,
  RegistrarSummary,
  ReplaceModuleInstructorsInput,
  SchedulableExamList,
  UpdateExamLockInput,
  UpdateExamScheduleInput,
  UserList,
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
    let instructorId: string | null = null;
    if (input.instructorId) {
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
      instructorId = instructor.id;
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
        const promotionalCourse = await (transaction as any).promotionalCourse.create({
          data: {
            code: input.code,
            title: input.title,
            description: input.description ?? null,
          },
          select: { id: true },
        });
        const intake = await (transaction as any).courseIntake.create({
          data: {
            promotionalCourseId: promotionalCourse.id,
            termId: trainingPeriod.id,
            name: input.trainingPeriod.name,
            startsAt: new Date(input.trainingPeriod.startsAt),
            endsAt: new Date(input.trainingPeriod.endsAt),
            instructorId,
          },
          select: { id: true },
        });
        const course = await transaction.course.create({
          data: {
            termId: trainingPeriod.id,
            code: input.code,
            title: input.title,
            description: input.description ?? null,
            isPromotional: true,
            instructorId,
            promotionalCourseId: promotionalCourse.id,
            intakeId: intake.id,
          } as any,
          include: courseInclude(actor.id),
        });

        await writeAuditEvent(transaction, actor.id, "term.created", "Term", trainingPeriod.id, {
          name: trainingPeriod.name,
          startsAt: trainingPeriod.startsAt.toISOString(),
          endsAt: trainingPeriod.endsAt.toISOString(),
        });
        await writeAuditEvent(transaction, actor.id, "course.created", "Course", course.id, {
          termId: course.termId,
          code: course.code,
          title: course.title,
          instructorId: course.instructorId,
          promotionalCourseId: promotionalCourse.id,
          intakeId: intake.id,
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

  async createCourseIntake(
    actor: AuthUser,
    sourceCourseId: string,
    input: RegistrarIntakeCreateInput,
  ): Promise<Course> {
    let instructorId: string | null = null;
    if (input.instructorId) {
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
        throw new BadRequestException("Select an active instructor as the intake lead.");
      }
      instructorId = instructor.id;
    }

    const source = await this.prisma.course.findUnique({
      where: { id: sourceCourseId },
      select: {
        id: true,
        code: true,
        title: true,
        description: true,
        archivedAt: true,
        promotionalCourseId: true,
      },
    });
    if (!source) {
      throw new NotFoundException("Promotional course not found.");
    }
    if (source.archivedAt) {
      throw new BadRequestException("Archived courses cannot be used to create a new intake.");
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        let promotionalCourse = source.promotionalCourseId
          ? await transaction.promotionalCourse.findUnique({
              where: { id: source.promotionalCourseId },
              select: { id: true, code: true, archivedAt: true },
            })
          : null;

        if (!promotionalCourse) {
          promotionalCourse =
            (await transaction.promotionalCourse.findUnique({
              where: { code: source.code },
              select: { id: true, code: true, archivedAt: true },
            })) ??
            (await transaction.promotionalCourse.create({
              data: {
                code: source.code,
                title: source.title,
                description: source.description ?? null,
              },
              select: { id: true, code: true, archivedAt: true },
            }));

          await transaction.course.update({
            where: { id: source.id },
            data: { promotionalCourseId: promotionalCourse.id },
          });
        }

        if (promotionalCourse.archivedAt) {
          throw new BadRequestException("Archived promotional courses cannot receive new intakes.");
        }

        const startsAt = new Date(input.trainingPeriod.startsAt);
        const endsAt = new Date(input.trainingPeriod.endsAt);
        const trainingPeriod = await transaction.term.create({
          data: {
            name: input.trainingPeriod.name,
            startsAt,
            endsAt,
          },
        });
        const code =
          input.code ?? (await this.nextIntakeCourseCode(transaction, promotionalCourse.code));

        const intake = await transaction.courseIntake.create({
          data: {
            promotionalCourseId: promotionalCourse.id,
            termId: trainingPeriod.id,
            name: input.trainingPeriod.name,
            startsAt,
            endsAt,
            instructorId,
          },
        });
        const course = await transaction.course.create({
          data: {
            termId: trainingPeriod.id,
            code,
            title: source.title,
            description: source.description ?? null,
            isPromotional: true,
            instructorId,
            promotionalCourseId: promotionalCourse.id,
            intakeId: intake.id,
          },
          include: courseInclude(actor.id),
        });

        const sourceModules = await transaction.module.findMany({
          where: { courseId: source.id },
          orderBy: { position: "asc" },
          select: { title: true, position: true, subjectId: true },
        });
        for (const sourceModule of sourceModules) {
          let subjectId = sourceModule.subjectId;
          if (!subjectId) {
            const existingSubject = await transaction.subject.findFirst({
              where: { promotionalCourseId: promotionalCourse.id, title: sourceModule.title },
              orderBy: { position: "asc" },
              select: { id: true },
            });
            subjectId =
              existingSubject?.id ??
              (
                await transaction.subject.create({
                  data: {
                    promotionalCourseId: promotionalCourse.id,
                    title: sourceModule.title,
                    position:
                      ((
                        await transaction.subject.aggregate({
                          where: { promotionalCourseId: promotionalCourse.id },
                          _max: { position: true },
                        })
                      )._max.position ?? -1) + 1,
                  },
                  select: { id: true },
                })
              ).id;
          }

          const intakeSubject = await transaction.intakeSubject.create({
            data: {
              intakeId: intake.id,
              subjectId,
              position: sourceModule.position,
            },
            select: { id: true },
          });
          await transaction.module.create({
            data: {
              courseId: course.id,
              title: sourceModule.title,
              position: sourceModule.position,
              subjectId,
              intakeSubjectId: intakeSubject.id,
            },
          });
        }

        await writeAuditEvent(transaction, actor.id, "term.created", "Term", trainingPeriod.id, {
          name: trainingPeriod.name,
          startsAt: trainingPeriod.startsAt.toISOString(),
          endsAt: trainingPeriod.endsAt.toISOString(),
        });
        await writeAuditEvent(
          transaction,
          actor.id,
          "registrar.course_intake_created",
          "CourseIntake",
          intake.id,
          {
            sourceCourseId: source.id,
            courseId: course.id,
            promotionalCourseId: promotionalCourse.id,
            code: course.code,
            title: course.title,
            instructorId,
            startsAt: intake.startsAt.toISOString(),
            endsAt: intake.endsAt.toISOString(),
          },
        );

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
          "An intake with that period name or course code already exists.",
        );
      }
      throw error;
    }
  }

  private async nextIntakeCourseCode(
    transaction: Prisma.TransactionClient,
    promotionalCode: string,
  ): Promise<string> {
    const base = `${promotionalCode}-${new Date().getUTCFullYear()}`.toUpperCase().slice(0, 20);
    let candidate = base;
    let counter = 2;

    while (
      await transaction.course.findUnique({
        where: { code: candidate },
        select: { id: true },
      })
    ) {
      const suffix = `-${counter++}`;
      candidate = `${base.slice(0, Math.max(1, 20 - suffix.length))}${suffix}`;
      if (counter > 999) {
        throw new ConflictException("Could not generate a unique intake code. Provide a code.");
      }
    }

    return candidate;
  }

  async createCourseSubject(
    actor: AuthUser,
    courseId: string,
    input: CreateModuleInput,
  ): Promise<RegistrarCourseSubject> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, code: true, archivedAt: true, promotionalCourseId: true, intakeId: true },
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
        const position = (last?.position ?? -1) + 1;
        const subjectDef = course.promotionalCourseId
          ? await (transaction as any).subject.create({
              data: {
                promotionalCourseId: course.promotionalCourseId,
                title: input.title,
                position,
              },
              select: { id: true },
            })
          : null;
        const intakeSubject =
          course.intakeId && subjectDef
            ? await (transaction as any).intakeSubject.create({
                data: { intakeId: course.intakeId, subjectId: subjectDef.id, position },
                select: { id: true },
              })
            : null;
        const subject = await transaction.module.create({
          data: {
            courseId,
            title: input.title,
            position,
            subjectId: subjectDef?.id ?? null,
            intakeSubjectId: intakeSubject?.id ?? null,
          } as any,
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
          {
            courseId,
            courseCode: course.code,
            title: subject.title,
            position: subject.position,
            subjectId: subjectDef?.id ?? null,
            intakeSubjectId: intakeSubject?.id ?? null,
          },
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
        _count: { select: { moduleInstructors: true } },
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
        activeModuleCount: instructor._count.moduleInstructors,
      })),
    };
  }

  async summary(): Promise<RegistrarSummary> {
    const now = new Date();
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const [courses, pendingCandidateCount, schedules] = await Promise.all([
      this.prisma.course.findMany({
        where: { isPromotional: true, archivedAt: null, term: { archivedAt: null } },
        select: {
          id: true,
          code: true,
          title: true,
          _count: {
            select: { enrollments: { where: { role: "STUDENT", status: "ACTIVE" } } },
          },
          modules: {
            select: { id: true, _count: { select: { moduleInstructors: true } } },
          },
        },
        orderBy: [{ term: { startsAt: "asc" } }, { code: "asc" }],
      }),
      this.prisma.user.count({
        where: {
          isActive: true,
          OR: [{ systemRole: "STUDENT" }, { userRoles: { some: { role: "STUDENT" } } }],
          enrollments: { none: { status: "ACTIVE" } },
        },
      }),
      this.listExamSchedules(),
    ]);

    const modulesMissingInstructors = courses.reduce(
      (count, course) =>
        count + course.modules.filter((module) => module._count.moduleInstructors === 0).length,
      0,
    );
    const upcomingExams = schedules.items.filter((schedule) => {
      const startAt = new Date(schedule.startAt);
      return startAt >= now && startAt <= nextWeek;
    });

    return {
      activeCourseCount: courses.length,
      enrolledCandidateCount: courses.reduce(
        (total, course) => total + course._count.enrollments,
        0,
      ),
      pendingCandidateCount,
      modulesMissingInstructors,
      examsNext7Days: {
        total: upcomingExams.length,
        approvedLocked: upcomingExams.filter(({ lockStatus }) => lockStatus === "APPROVED_LOCKED")
          .length,
      },
      activeCourses: courses.slice(0, 6).map((course) => ({
        id: course.id,
        code: course.code,
        title: course.title,
        enrollmentCount: course._count.enrollments,
      })),
      upcomingExams: upcomingExams.slice(0, 6),
    };
  }

  async listCourseAssignments(courseId: string): Promise<CourseAssignments> {
    const course = await this.findCourse(courseId);
    const modules = await this.prisma.module.findMany({
      where: { courseId },
      orderBy: { position: "asc" },
      select: {
        id: true,
        title: true,
        position: true,
        moduleInstructors: {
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
      course: { id: course.id, code: course.code, title: course.title },
      modules: modules.map((module) => ({
        id: module.id,
        title: module.title,
        position: module.position,
        instructors: module.moduleInstructors.map(({ instructor }) => instructor),
      })),
    };
  }

  async replaceModuleInstructors(
    actor: AuthUser,
    courseId: string,
    moduleId: string,
    input: ReplaceModuleInstructorsInput,
  ): Promise<CourseAssignments> {
    const course = await this.findCourse(courseId);
    if (course.archivedAt) {
      throw new BadRequestException("Archived courses cannot be changed.");
    }

    const module = await this.prisma.module.findFirst({
      where: { id: moduleId, courseId },
      select: { id: true },
    });
    if (!module) {
      throw new NotFoundException("Subject not found in this course.");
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
      const current = await transaction.moduleInstructor.findMany({
        where: { moduleId },
        select: { instructorId: true },
      });
      const before = current.map(({ instructorId }) => instructorId).sort();
      const after = [...input.instructorIds].sort();
      if (before.length === after.length && before.every((id, index) => id === after[index])) {
        return;
      }

      await transaction.moduleInstructor.deleteMany({ where: { moduleId } });
      if (input.instructorIds.length > 0) {
        await transaction.moduleInstructor.createMany({
          data: input.instructorIds.map((instructorId) => ({ moduleId, instructorId })),
        });
      }

      const moduleRow = await (transaction as any).module.findUnique({
        where: { id: moduleId },
        select: { intakeSubjectId: true, course: { select: { intakeId: true } } },
      });
      if (moduleRow?.intakeSubjectId) {
        await (transaction as any).intakeSubjectInstructor.deleteMany({
          where: { intakeSubjectId: moduleRow.intakeSubjectId },
        });
        if (input.instructorIds.length > 0) {
          await (transaction as any).intakeSubjectInstructor.createMany({
            data: input.instructorIds.map((instructorId) => ({
              intakeSubjectId: moduleRow.intakeSubjectId,
              instructorId,
            })),
            skipDuplicates: true,
          });
        }
      }

      for (const instructorId of input.instructorIds) {
        const existingEnrollment = await transaction.enrollment.findUnique({
          where: { courseId_userId: { courseId, userId: instructorId } },
          select: { role: true },
        });
        if (!existingEnrollment) {
          await transaction.enrollment.create({
            data: { courseId, userId: instructorId, role: "INSTRUCTOR", status: "ACTIVE" },
          });
        } else if (existingEnrollment.role === "INSTRUCTOR") {
          await transaction.enrollment.update({
            where: { courseId_userId: { courseId, userId: instructorId } },
            data: { status: "ACTIVE" },
          });
        }
        const intakeId = moduleRow?.course?.intakeId;
        if (intakeId) {
          const existingIntake = await (transaction as any).intakeEnrollment
            .findUnique({
              where: { intakeId_userId: { intakeId, userId: instructorId } },
              select: { role: true },
            })
            .catch(() => null);
          if (!existingIntake) {
            await (transaction as any).intakeEnrollment.create({
              data: { intakeId, userId: instructorId, role: "INSTRUCTOR", status: "ACTIVE" },
            });
          } else if (existingIntake.role === "INSTRUCTOR") {
            await (transaction as any).intakeEnrollment.update({
              where: { intakeId_userId: { intakeId, userId: instructorId } },
              data: { status: "ACTIVE" },
            });
          }
        }
      }

      const stillAssigned = await transaction.moduleInstructor.findMany({
        where: { module: { courseId } },
        select: { instructorId: true },
      });
      const stillAssignedIds = new Set(stillAssigned.map((r) => r.instructorId));
      const removed = before.filter((id) => !after.includes(id) && !stillAssignedIds.has(id));
      if (removed.length > 0) {
        await transaction.enrollment.updateMany({
          where: { courseId, userId: { in: removed }, role: "INSTRUCTOR" },
          data: { status: "INACTIVE" },
        });
        const intakeId = moduleRow?.course?.intakeId;
        if (intakeId) {
          await (transaction as any).intakeEnrollment
            .updateMany({
              where: { intakeId, userId: { in: removed }, role: "INSTRUCTOR" },
              data: { status: "INACTIVE" },
            })
            .catch(() => undefined);
        }
      }

      const lead = await transaction.course.findUnique({
        where: { id: courseId },
        select: { instructorId: true },
      });
      if (!lead?.instructorId && input.instructorIds[0]) {
        await transaction.course.update({
          where: { id: courseId },
          data: { instructorId: input.instructorIds[0] },
        });
      }

      await writeAuditEvent(
        transaction,
        actor,
        "registrar.module_instructors_replaced",
        "Module",
        moduleId,
        { courseId, before, after, intakeSubjectId: moduleRow?.intakeSubjectId ?? null },
      );
    });

    return this.listCourseAssignments(courseId);
  }

  async schedulableExams(courseId: string): Promise<SchedulableExamList> {
    await this.findCourse(courseId);
    const exams = await this.prisma.assessment.findMany({
      where: {
        courseId,
        examSchedules: { none: { courseId } },
      },
      select: { id: true, title: true, status: true, timeLimitMinutes: true },
      orderBy: { title: "asc" },
    });
    return { items: exams };
  }

  async createExamSchedule(
    actor: AuthUser,
    courseId: string,
    input: CreateExamScheduleInput,
  ): Promise<ExamSchedule> {
    const course = await this.findCourse(courseId);
    if (course.archivedAt) {
      throw new BadRequestException("Archived courses cannot be changed.");
    }

    const assessment = await this.prisma.assessment.findUnique({
      where: { id: input.assessmentId },
      select: { id: true, courseId: true },
    });
    if (!assessment) {
      throw new NotFoundException("Assessment not found.");
    }
    if (assessment.courseId !== courseId) {
      throw new BadRequestException("Select an assessment belonging to this course.");
    }

    try {
      const schedule = await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.examSchedule.create({
          data: {
            courseId,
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
            courseId,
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

  async listExamSchedules(): Promise<ExamScheduleList> {
    const schedules = await this.prisma.examSchedule.findMany({
      include: {
        course: { select: { id: true, code: true, title: true } },
        assessment: {
          select: {
            id: true,
            title: true,
            course: { select: { id: true, code: true, title: true } },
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
              other.courseId === schedule.courseId &&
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
        course: { select: { id: true, archivedAt: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException("Exam schedule not found.");
    }
    if (existing.course.archivedAt) {
      throw new BadRequestException("Archived courses cannot be changed.");
    }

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
            course: { select: { id: true, archivedAt: true } },
          },
        });
        if (!current) {
          throw new NotFoundException("Exam schedule not found.");
        }
        if (current.course.archivedAt) {
          throw new BadRequestException("Archived courses cannot be changed.");
        }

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
            courseId: current.course.id,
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

  async updateExamLock(
    actor: AuthUser,
    examId: string,
    input: UpdateExamLockInput,
  ): Promise<ExamSchedule> {
    const existing = await this.prisma.examSchedule.findUnique({
      where: { id: examId },
      select: {
        id: true,
        lockStatus: true,
        course: { select: { id: true, archivedAt: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException("Exam schedule not found.");
    }
    if (existing.course.archivedAt) {
      throw new BadRequestException("Archived courses cannot be changed.");
    }

    if (existing.lockStatus !== input.lockStatus) {
      await this.prisma.$transaction(async (transaction) => {
        await transaction.examSchedule.update({
          where: { id: examId },
          data: { lockStatus: input.lockStatus },
        });
        await writeAuditEvent(
          transaction,
          actor,
          input.lockStatus === "APPROVED_LOCKED"
            ? "registrar.exam_locked"
            : "registrar.exam_unlocked",
          "ExamSchedule",
          examId,
          {
            courseId: existing.course.id,
            before: existing.lockStatus,
            after: input.lockStatus,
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

  private async findCourse(courseId: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, code: true, title: true, archivedAt: true },
    });
    if (!course) {
      throw new NotFoundException("Course not found.");
    }
    return course;
  }

  private rethrowDuplicateExamSchedule(error: unknown): void {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      throw new ConflictException("This assessment already has a schedule for the course.");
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
      course: {
        id: string;
        code: string;
        title: string;
      };
      assessment: {
        title: string;
        course: { id: string; code: string; title: string };
      };
    },
    conflictsWith: string[],
  ): ExamSchedule {
    return {
      id: schedule.id,
      assessmentId: schedule.assessmentId,
      examTitle: schedule.assessment.title,
      course: schedule.course,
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

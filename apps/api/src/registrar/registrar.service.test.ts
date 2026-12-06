import type { AuthUser } from "@enc/contracts";
import { updateExamScheduleSchema, updateIntakeEnrollmentSchema } from "@enc/contracts";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import { RegistrarService } from "./registrar.service.js";

const intakeId = "11111111-1111-4111-8111-111111111111";
const courseId = "22222222-2222-4222-8222-222222222222";
const termId = "29292929-2929-4929-8929-292929292929";
const moduleId = "33333333-3333-4333-8333-333333333333";
const instructorId = "44444444-4444-4444-8444-444444444444";
const scheduleId = "55555555-5555-4555-8555-555555555555";
const assessmentId = "66666666-6666-4666-8666-666666666666";

const registrar: AuthUser = {
  id: "77777777-7777-4777-8777-777777777777",
  email: "registrar@example.edu",
  displayName: "Registrar",
  systemRole: "ACADEMIC_REGISTRAR",
  roles: ["ACADEMIC_REGISTRAR"],
  permissions: [],
  isActive: true,
  lastLoginAt: null,
};

function makeService() {
  const transaction = {
    user: { create: vi.fn() },
    term: { create: vi.fn() },
    course: { create: vi.fn() },
    intake: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    module: { findFirst: vi.fn(), create: vi.fn() },
    intakeModuleInstructor: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    intakeEnrollment: {
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn(),
      update: vi.fn(),
      findUnique: vi.fn(),
    },
    examSchedule: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    auditEvent: { create: vi.fn().mockResolvedValue({}) },
  };
  const prisma = {
    intake: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    module: { findMany: vi.fn(), findFirst: vi.fn() },
    user: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    course: { findUnique: vi.fn() },
    assessment: { findMany: vi.fn(), findUnique: vi.fn() },
    intakeEnrollment: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
    },
    intakeModuleInstructor: { count: vi.fn() },
    examSchedule: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    $transaction: vi.fn(async (arg: unknown) =>
      Array.isArray(arg)
        ? Promise.all(arg)
        : (arg as (tx: typeof transaction) => unknown)(transaction),
    ),
  };

  return {
    service: new RegistrarService(prisma as unknown as PrismaService),
    prisma,
    transaction,
  };
}

function intakeRecord(status: "UPCOMING" | "ACTIVE" | "COMPLETED" | "ARCHIVED" = "ACTIVE") {
  return {
    id: intakeId,
    courseId,
    code: "LSPC-2026-B2",
    name: "LSPC Batch 2",
    status,
    startsAt: new Date("2026-09-01T00:00:00.000Z"),
    endsAt: new Date("2026-12-01T00:00:00.000Z"),
    capacity: 50,
    course: { id: courseId, code: "LSPC", title: "Leadership and Staff Planning" },
    coordinator: null,
    enrollments: [],
    moduleInstructors: [],
  };
}

function intakeEnrollmentRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    intakeId,
    userId: instructorId,
    status: "ENROLLED",
    enrolledAt: new Date("2026-09-01T00:00:00.000Z"),
    statusReason: null,
    user: {
      displayName: "Candidate",
      rank: "AB",
      serviceNumber: "N12345",
      email: "candidate@example.edu",
    },
    ...overrides,
  };
}

function scheduleRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: scheduleId,
    intakeId,
    assessmentId,
    startAt: new Date("2026-12-10T10:00:00.000Z"),
    endAt: new Date("2026-12-10T11:00:00.000Z"),
    durationMinutes: 60,
    venue: "CBT Lab",
    lockStatus: "DRAFT" as const,
    intake: {
      id: intakeId,
      code: "LSPC-2026-B2",
      name: "LSPC Batch 2",
      status: "ACTIVE" as const,
      course: { code: "LSPC", title: "Leadership and Staff Planning" },
    },
    assessment: {
      id: assessmentId,
      title: "Staff Planning Examination",
      course: { code: "LSPC", title: "Leadership and Staff Planning" },
    },
    ...overrides,
  };
}

describe("RegistrarService", () => {
  it("registers candidate profiles as pending Students without credentials", async () => {
    const { service, transaction } = makeService();
    const candidate = {
      id: "88888888-8888-4888-8888-888888888888",
      email: "candidate@example.edu",
      displayName: "Candidate",
      systemRole: "STUDENT",
      userRoles: [{ role: "STUDENT" }],
      isActive: false,
      accountStatus: "PENDING",
      serviceNumber: "N12345",
      rank: "AB1",
      phone: null,
      passwordHash: null,
      passwordSalt: null,
      lockedUntil: null,
      lastLoginAt: null,
    };
    transaction.user.create.mockResolvedValue(candidate);

    await expect(
      service.registerStudent(registrar, {
        serviceNumber: "N12345",
        rank: "AB1",
        displayName: "Candidate",
        email: "candidate@example.edu",
      }),
    ).resolves.toMatchObject({ systemRole: "STUDENT", status: "PENDING", isActive: false });

    expect(transaction.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          systemRole: "STUDENT",
          accountStatus: "PENDING",
          isActive: false,
          passwordHash: null,
          passwordSalt: null,
        }),
      }),
    );
    expect(transaction.auditEvent.create).toHaveBeenCalled();
  });

  it("reports duplicate candidate email or service number as a conflict", async () => {
    const { service, transaction } = makeService();
    transaction.user.create.mockRejectedValue({ code: "P2002" });

    await expect(
      service.registerStudent(registrar, {
        serviceNumber: "N12345",
        rank: "AB1",
        displayName: "Candidate",
        email: "candidate@example.edu",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("creates a promotional course and its training period atomically", async () => {
    const { service, prisma, transaction } = makeService();
    const startsAt = new Date("2026-09-01T00:00:00.000Z");
    const endsAt = new Date("2026-12-01T00:00:00.000Z");
    const createdAt = new Date("2026-08-01T00:00:00.000Z");
    prisma.user.findFirst.mockResolvedValue({ id: instructorId });
    transaction.term.create.mockResolvedValue({
      id: termId,
      name: "LSPC 2026-09-01 to 2026-12-01",
      startsAt,
      endsAt,
    });
    transaction.course.create.mockResolvedValue({
      id: courseId,
      termId,
      code: "LSPC",
      title: "Leading Seaman Promotional Course",
      description: null,
      isPromotional: true,
      instructorId,
      archivedAt: null,
      createdAt,
      updatedAt: createdAt,
      term: {
        id: termId,
        name: "LSPC 2026-09-01 to 2026-12-01",
        startsAt,
        endsAt,
      },
      instructor: {
        id: instructorId,
        displayName: "Instructor",
        email: "instructor@example.edu",
      },
      _count: { sections: 0, enrollments: 0 },
      enrollments: [],
    });

    await expect(
      service.createPromotionalCourse(registrar, {
        code: "LSPC",
        title: "Leading Seaman Promotional Course",
        instructorId,
        trainingPeriod: {
          name: "LSPC 2026-09-01 to 2026-12-01",
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
        },
      }),
    ).resolves.toMatchObject({
      id: courseId,
      code: "LSPC",
      term: { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() },
    });

    expect(transaction.term.create).toHaveBeenCalledWith({
      data: {
        name: "LSPC 2026-09-01 to 2026-12-01",
        startsAt,
        endsAt,
      },
    });
    expect(transaction.course.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          termId,
          code: "LSPC",
          instructorId,
          isPromotional: true,
        }),
      }),
    );
    expect(transaction.auditEvent.create).toHaveBeenCalledTimes(2);
  });

  it("adds a course subject at the next position and audits it", async () => {
    const { service, prisma, transaction } = makeService();
    const now = new Date("2026-01-01T00:00:00.000Z");
    prisma.course.findUnique.mockResolvedValue({ id: courseId, code: "LSPC", archivedAt: null });
    transaction.module.findFirst.mockResolvedValue({ position: 2 });
    transaction.module.create.mockResolvedValue({
      id: moduleId,
      courseId,
      title: "Naval Leadership",
      position: 3,
      createdAt: now,
      updatedAt: now,
    });

    await expect(
      service.createCourseSubject(registrar, courseId, { title: "Naval Leadership" }),
    ).resolves.toMatchObject({ title: "Naval Leadership", position: 3 });
    expect(transaction.module.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { courseId, title: "Naval Leadership", position: 3 },
      }),
    );
    expect(transaction.auditEvent.create).toHaveBeenCalled();
  });

  it("filters and paginates intake listings", async () => {
    const { service, prisma } = makeService();
    prisma.intake.findMany.mockResolvedValue([intakeRecord()]);
    prisma.intake.count.mockResolvedValue(1);

    await expect(
      service.listIntakes({
        status: "ACTIVE",
        courseTrack: "lspc",
        q: "batch",
        page: 2,
        pageSize: 10,
      }),
    ).resolves.toMatchObject({
      items: [{ id: intakeId, enrollmentCount: 0, assignedInstructorsCount: 0 }],
      total: 1,
      page: 2,
      pageSize: 10,
    });
    expect(prisma.intake.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "ACTIVE",
          course: { code: { contains: "lspc", mode: "insensitive" } },
          OR: expect.any(Array),
        }),
        skip: 10,
        take: 10,
      }),
    );
  });

  it("returns registrar KPIs using active intake and schedule metadata", async () => {
    const { service, prisma } = makeService();
    prisma.intake.count.mockResolvedValue(1);
    prisma.intake.findMany.mockResolvedValue([intakeRecord()]);
    prisma.user.count.mockResolvedValue(3);
    prisma.module.findMany.mockResolvedValue([{ courseId, instructorAssignments: [] }]);
    prisma.examSchedule.findMany.mockResolvedValue([]);

    await expect(service.summary()).resolves.toMatchObject({
      activeIntakeCount: 1,
      enrolledCandidateCount: 0,
      pendingCandidateCount: 3,
      modulesMissingInstructors: 1,
      examsNext7Days: { total: 0, approvedLocked: 0 },
      upcomingExams: [],
    });
  });

  it("creates intakes with normalized codes and an audit event", async () => {
    const { service, prisma, transaction } = makeService();
    prisma.course.findUnique.mockResolvedValue({ id: courseId, archivedAt: null });
    transaction.intake.create.mockResolvedValue(intakeRecord("UPCOMING"));

    const result = await service.createIntake(registrar, {
      code: "lspc-2026-b2",
      name: "LSPC Batch 2",
      courseId,
      startsAt: "2026-09-01T00:00:00.000Z",
      endsAt: "2026-12-01T00:00:00.000Z",
      capacity: 50,
    });

    expect(result.status).toBe("UPCOMING");
    expect(transaction.intake.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ code: "LSPC-2026-B2", capacity: 50 }),
      }),
    );
    expect(transaction.auditEvent.create).toHaveBeenCalled();
  });

  it("keeps archived intakes read-only", async () => {
    const { service, prisma } = makeService();
    prisma.intake.findUnique.mockResolvedValue(intakeRecord("ARCHIVED"));

    await expect(
      service.updateIntake(registrar, intakeId, { name: "Updated batch" }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("only allows intake lifecycle transitions in order", async () => {
    const { service, prisma } = makeService();
    prisma.intake.findUnique.mockResolvedValue(intakeRecord("UPCOMING"));

    await expect(
      service.updateIntake(registrar, intakeId, { status: "COMPLETED" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("returns a paginated roster without exposing unavailable progress as a false zero", async () => {
    const { service, prisma } = makeService();
    prisma.intake.findUnique.mockResolvedValue(intakeRecord());
    prisma.intakeEnrollment.findMany.mockResolvedValue([intakeEnrollmentRecord()]);
    prisma.intakeEnrollment.count.mockResolvedValue(1);

    await expect(
      service.listIntakeEnrollments(intakeId, {
        q: "N123",
        status: "ENROLLED",
        page: 1,
        pageSize: 25,
      }),
    ).resolves.toMatchObject({
      items: [{ candidate: { serviceNumber: "N12345" }, moduleProgressPct: null }],
      total: 1,
    });
  });

  it("enrolls only eligible students within intake capacity and audits each enrollment", async () => {
    const { service, prisma, transaction } = makeService();
    prisma.intake.findUnique.mockResolvedValue(intakeRecord());
    prisma.user.findMany.mockResolvedValue([{ id: instructorId, serviceNumber: "N12345" }]);
    transaction.intake.findUnique.mockResolvedValue({ status: "ACTIVE", capacity: 50 });
    transaction.intakeEnrollment.create.mockResolvedValue(intakeEnrollmentRecord());

    const result = await service.enrollCandidates(registrar, intakeId, {
      candidateIds: [instructorId],
      serviceNumbers: [],
    });

    expect(result).toHaveLength(1);
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            { OR: [{ isActive: true }, { accountStatus: "PENDING" }] },
            {
              OR: [{ systemRole: "STUDENT" }, { userRoles: { some: { role: "STUDENT" } } }],
            },
          ]),
        }),
      }),
    );
    expect(transaction.auditEvent.create).toHaveBeenCalled();
  });

  it("previews CSV service numbers and does not expose non-candidate profiles", async () => {
    const { service, prisma } = makeService();
    prisma.intake.findUnique.mockResolvedValue(intakeRecord());
    prisma.user.findMany.mockResolvedValue([
      {
        id: instructorId,
        serviceNumber: "N12345",
        displayName: "Candidate",
        rank: "AB",
        isActive: true,
        systemRole: "STUDENT",
        userRoles: [],
        intakeEnrollments: [],
      },
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        serviceNumber: "N54321",
        displayName: "Not Candidate",
        rank: "LT",
        isActive: true,
        systemRole: "INSTRUCTOR",
        userRoles: [],
        intakeEnrollments: [],
      },
    ]);
    prisma.intakeEnrollment.count.mockResolvedValue(0);

    const result = await service.validateEnrollmentImport(intakeId, {
      serviceNumbers: ["N12345", "N12345", "N54321", "NO-MATCH"],
    });

    expect(result.items.map(({ valid }) => valid)).toEqual([true, false, false, false]);
    expect(result.items[1]?.reason).toContain("Duplicate");
    expect(result.items[2]?.candidate).toBeNull();
    expect(result.items[3]?.reason).toContain("No candidate");
  });

  it("transfers enrollments with a reason and writes an audit event", async () => {
    const { service, prisma, transaction } = makeService();
    const targetIntakeId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const existing = {
      ...intakeEnrollmentRecord(),
      intake: { id: intakeId, status: "ACTIVE" },
    };
    const moved = intakeEnrollmentRecord({ intakeId: targetIntakeId });
    prisma.intakeEnrollment.findUnique.mockResolvedValueOnce(existing).mockResolvedValueOnce(null);
    prisma.intake.findUnique.mockResolvedValue({
      ...intakeRecord("UPCOMING"),
      id: targetIntakeId,
    });
    prisma.intakeEnrollment.findFirst.mockResolvedValue(null);
    prisma.intakeEnrollment.count.mockResolvedValue(0);
    transaction.intakeEnrollment.findUnique.mockResolvedValue({
      ...existing,
      intake: { id: intakeId, status: "ACTIVE" },
    });
    transaction.intake.findUnique.mockResolvedValue({ status: "UPCOMING", capacity: 50 });
    transaction.intakeEnrollment.count.mockResolvedValue(0);
    transaction.intakeEnrollment.update.mockResolvedValue(moved);

    await expect(
      service.updateIntakeEnrollment(registrar, existing.id, {
        targetIntakeId,
        reason: "Operational reallocation",
      }),
    ).resolves.toMatchObject({ intakeId: targetIntakeId, status: "ENROLLED" });
    expect(transaction.auditEvent.create).toHaveBeenCalled();
  });

  it("returns active instructors with workload counts", async () => {
    const { service, prisma } = makeService();
    prisma.user.findMany.mockResolvedValue([
      {
        id: instructorId,
        displayName: "Instructor",
        rank: "LT",
        serviceNumber: "N12345",
        _count: { assignedModules: 3 },
      },
    ]);

    await expect(service.eligibleInstructors({ q: "N123" })).resolves.toMatchObject({
      items: [{ id: instructorId, activeModuleCount: 3 }],
    });
  });

  it("lists unscheduled assessments as metadata only", async () => {
    const { service, prisma } = makeService();
    prisma.intake.findUnique.mockResolvedValue(intakeRecord());
    prisma.assessment.findMany.mockResolvedValue([
      { id: assessmentId, title: "Final Exam", status: "PUBLISHED", timeLimitMinutes: 90 },
    ]);

    await expect(service.schedulableExams(intakeId)).resolves.toEqual({
      items: [{ id: assessmentId, title: "Final Exam", status: "PUBLISHED", timeLimitMinutes: 90 }],
    });
    expect(prisma.assessment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: { id: true, title: true, status: true, timeLimitMinutes: true },
      }),
    );
  });

  it("creates exam schedules only for the intake's course and audits them", async () => {
    const { service, prisma, transaction } = makeService();
    prisma.intake.findUnique.mockResolvedValue(intakeRecord());
    prisma.assessment.findUnique.mockResolvedValue({ id: assessmentId, courseId });
    transaction.intake.findUnique.mockResolvedValue({ status: "ACTIVE" });
    transaction.examSchedule.create.mockResolvedValue({
      id: scheduleId,
      startAt: new Date("2026-12-10T10:00:00.000Z"),
      endAt: new Date("2026-12-10T11:00:00.000Z"),
      durationMinutes: 60,
      venue: "CBT Lab",
    });
    prisma.examSchedule.findMany.mockResolvedValue([scheduleRecord()]);

    const result = await service.createExamSchedule(registrar, intakeId, {
      assessmentId,
      startAt: "2026-12-10T10:00:00.000Z",
      endAt: "2026-12-10T11:00:00.000Z",
      durationMinutes: 60,
      venue: "CBT Lab",
    });

    expect(result.id).toBe(scheduleId);
    expect(transaction.auditEvent.create).toHaveBeenCalled();
  });

  it("returns module titles and assigned instructor metadata without lesson or exam content", async () => {
    const { service, prisma } = makeService();
    prisma.intake.findUnique.mockResolvedValue(intakeRecord());
    prisma.module.findMany.mockResolvedValue([
      {
        id: moduleId,
        title: "Operational Planning",
        position: 0,
        instructorAssignments: [
          {
            instructor: {
              id: instructorId,
              displayName: "Instructor",
              rank: "LT",
              serviceNumber: "N12345",
            },
          },
        ],
      },
    ]);

    await expect(service.listIntakeAssignments(intakeId)).resolves.toMatchObject({
      intake: { id: intakeId, status: "ACTIVE" },
      modules: [
        {
          id: moduleId,
          title: "Operational Planning",
          instructors: [{ id: instructorId, displayName: "Instructor" }],
        },
      ],
    });
    expect(prisma.module.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          id: true,
          title: true,
          position: true,
          instructorAssignments: expect.any(Object),
        }),
      }),
    );
    expect(prisma.module.findMany.mock.calls[0]?.[0]).not.toHaveProperty("include");
  });

  it("rejects instructor changes for archived intakes", async () => {
    const { service, prisma } = makeService();
    prisma.intake.findUnique.mockResolvedValue(intakeRecord("ARCHIVED"));

    await expect(
      service.replaceModuleInstructors(registrar, intakeId, moduleId, { instructorIds: [] }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.module.findFirst).not.toHaveBeenCalled();
  });

  it("rejects inactive or non-instructor users", async () => {
    const { service, prisma } = makeService();
    prisma.intake.findUnique.mockResolvedValue(intakeRecord());
    prisma.module.findFirst.mockResolvedValue({ id: moduleId });
    prisma.user.findMany.mockResolvedValue([]);

    await expect(
      service.replaceModuleInstructors(registrar, intakeId, moduleId, {
        instructorIds: [instructorId],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("replaces module instructors atomically and audits the change", async () => {
    const { service, prisma, transaction } = makeService();
    prisma.intake.findUnique.mockResolvedValue(intakeRecord());
    prisma.module.findFirst.mockResolvedValue({ id: moduleId });
    prisma.user.findMany.mockResolvedValue([{ id: instructorId }]);
    transaction.intake.findUnique.mockResolvedValue({ status: "ACTIVE" });
    transaction.intakeModuleInstructor.findMany.mockResolvedValue([]);
    prisma.module.findMany.mockResolvedValue([
      {
        id: moduleId,
        title: "Operational Planning",
        position: 0,
        instructorAssignments: [
          {
            instructor: {
              id: instructorId,
              displayName: "Instructor",
              rank: null,
              serviceNumber: null,
            },
          },
        ],
      },
    ]);

    await service.replaceModuleInstructors(registrar, intakeId, moduleId, {
      instructorIds: [instructorId],
    });

    expect(transaction.intakeModuleInstructor.deleteMany).toHaveBeenCalledWith({
      where: { intakeId, moduleId },
    });
    expect(transaction.intakeModuleInstructor.createMany).toHaveBeenCalledWith({
      data: [{ intakeId, moduleId, instructorId }],
    });
    expect(transaction.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "registrar.module_instructors_replaced",
          entityType: "Module",
          entityId: moduleId,
        }),
      }),
    );
  });

  it("marks schedules that are less than four hours apart for the same intake", async () => {
    const { service, prisma } = makeService();
    prisma.examSchedule.findMany.mockResolvedValue([
      scheduleRecord(),
      scheduleRecord({
        id: "88888888-8888-4888-8888-888888888888",
        assessmentId: "99999999-9999-4999-8999-999999999999",
        startAt: new Date("2026-12-10T13:00:00.000Z"),
        endAt: new Date("2026-12-10T14:00:00.000Z"),
      }),
    ]);

    const result = await service.listExamSchedules();

    expect(result.items.map(({ hasConflict }) => hasConflict)).toEqual([true, true]);
    expect(result.items[0]?.conflictsWith).toEqual(["88888888-8888-4888-8888-888888888888"]);
    expect(prisma.examSchedule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: {
          intake: expect.any(Object),
          assessment: { select: { id: true, title: true, course: expect.any(Object) } },
        },
      }),
    );
  });

  it("requires a reason to reschedule a locked exam within two hours", async () => {
    const { service, prisma, transaction } = makeService();
    const startAt = new Date(Date.now() + 60 * 60 * 1000);
    prisma.examSchedule.findUnique.mockResolvedValue({
      id: scheduleId,
      startAt,
      endAt: new Date(startAt.getTime() + 60 * 60 * 1000),
      durationMinutes: 60,
      venue: "CBT Lab",
      lockStatus: "APPROVED_LOCKED",
      intake: { id: intakeId, status: "ACTIVE" },
    });
    transaction.examSchedule.findUnique.mockResolvedValue({
      id: scheduleId,
      startAt,
      endAt: new Date(startAt.getTime() + 60 * 60 * 1000),
      durationMinutes: 60,
      venue: "CBT Lab",
      lockStatus: "APPROVED_LOCKED",
      intake: { id: intakeId, status: "ACTIVE" },
    });

    await expect(
      service.updateExamSchedule(registrar, scheduleId, {
        startAt: new Date(startAt.getTime() + 60 * 60 * 1000).toISOString(),
        endAt: new Date(startAt.getTime() + 2 * 60 * 60 * 1000).toISOString(),
        durationMinutes: 60,
        venue: "CBT Lab",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction.examSchedule.update).not.toHaveBeenCalled();
  });

  it("updates schedule fields and writes an audit event without changing lock status", async () => {
    const { service, prisma, transaction } = makeService();
    const existing = {
      id: scheduleId,
      startAt: new Date("2026-12-10T10:00:00.000Z"),
      endAt: new Date("2026-12-10T11:00:00.000Z"),
      durationMinutes: 60,
      venue: "CBT Lab",
      lockStatus: "DRAFT",
      intake: { id: intakeId, status: "ACTIVE" },
    };
    prisma.examSchedule.findUnique.mockResolvedValue(existing);
    transaction.examSchedule.findUnique.mockResolvedValue(existing);
    prisma.examSchedule.findMany.mockResolvedValue([
      scheduleRecord({
        startAt: new Date("2026-12-11T10:00:00.000Z"),
        endAt: new Date("2026-12-11T12:00:00.000Z"),
        durationMinutes: 90,
        venue: "Main Hall",
      }),
    ]);

    const result = await service.updateExamSchedule(registrar, scheduleId, {
      startAt: "2026-12-11T10:00:00.000Z",
      endAt: "2026-12-11T12:00:00.000Z",
      durationMinutes: 90,
      venue: "Main Hall",
    });

    expect(transaction.examSchedule.update).toHaveBeenCalledWith({
      where: { id: scheduleId },
      data: {
        startAt: new Date("2026-12-11T10:00:00.000Z"),
        endAt: new Date("2026-12-11T12:00:00.000Z"),
        durationMinutes: 90,
        venue: "Main Hall",
      },
    });
    expect(transaction.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "registrar.exam_schedule_updated" }),
      }),
    );
    expect(result.lockStatus).toBe("DRAFT");
  });

  it("keeps exam lock status read-only in schedule update input", () => {
    const result = updateExamScheduleSchema.safeParse({
      startAt: "2026-12-10T10:00:00.000Z",
      endAt: "2026-12-10T11:00:00.000Z",
      durationMinutes: 60,
      venue: "CBT Lab",
      lockStatus: "APPROVED_LOCKED",
    });

    expect(result.success).toBe(false);
  });

  it("requires a reason for transfers, deferrals, and withdrawals", () => {
    expect(updateIntakeEnrollmentSchema.safeParse({ status: "WITHDRAWN" }).success).toBe(false);
    expect(
      updateIntakeEnrollmentSchema.safeParse({
        targetIntakeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      }).success,
    ).toBe(false);
  });

  it("rejects schedule changes for archived intakes", async () => {
    const { service, prisma } = makeService();
    prisma.examSchedule.findUnique.mockResolvedValue({
      id: scheduleId,
      startAt: new Date("2026-12-10T10:00:00.000Z"),
      endAt: new Date("2026-12-10T11:00:00.000Z"),
      durationMinutes: 60,
      venue: "CBT Lab",
      lockStatus: "DRAFT",
      intake: { id: intakeId, status: "ARCHIVED" },
    });

    await expect(
      service.updateExamSchedule(registrar, scheduleId, {
        startAt: "2026-12-10T10:00:00.000Z",
        endAt: "2026-12-10T11:00:00.000Z",
        durationMinutes: 60,
        venue: "CBT Lab",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("returns not found when the intake does not exist", async () => {
    const { service, prisma } = makeService();
    prisma.intake.findUnique.mockResolvedValue(null);

    await expect(service.listIntakeAssignments(intakeId)).rejects.toBeInstanceOf(NotFoundException);
  });
});

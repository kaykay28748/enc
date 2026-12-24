import type { AuthUser } from "@enc/contracts";
import { updateExamScheduleSchema } from "@enc/contracts";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { PinIssuanceService } from "../auth/pin-issuance.service.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import { RegistrarService } from "./registrar.service.js";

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
    user: { create: vi.fn(), findFirst: vi.fn() },
    term: { create: vi.fn() },
    promotionalCourse: { create: vi.fn() },
    subject: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
    course: {
      create: vi.fn(),
      update: vi.fn(),
      findUnique: vi.fn().mockResolvedValue({ instructorId: null }),
      aggregate: vi.fn().mockResolvedValue({ _max: { offeringNumber: null } }),
    },
    module: { findFirst: vi.fn(), create: vi.fn(), createMany: vi.fn() },
    section: { createMany: vi.fn() },
    moduleInstructor: {
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    enrollment: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      upsert: vi.fn().mockResolvedValue({}),
    },
    examSchedule: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    auditEvent: { create: vi.fn().mockResolvedValue({}) },
    credentialIssuance: { create: vi.fn().mockResolvedValue({ id: "issuance-id" }) },
  };
  const prisma = {
    module: { findMany: vi.fn(), findFirst: vi.fn() },
    promotionalCourse: { findMany: vi.fn(), findUnique: vi.fn() },
    subject: { findMany: vi.fn(), findFirst: vi.fn() },
    user: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    course: { findUnique: vi.fn(), findMany: vi.fn() },
    assessment: { findMany: vi.fn(), findUnique: vi.fn() },
    moduleInstructor: { count: vi.fn() },
    examSchedule: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    $transaction: vi.fn(async (arg: unknown) =>
      Array.isArray(arg)
        ? Promise.all(arg)
        : (arg as (tx: typeof transaction) => unknown)(transaction),
    ),
  };

  const pinIssuance = {
    preparePin: vi.fn().mockResolvedValue({
      pin: "48291",
      salt: "test-salt",
      hash: "scrypt$32768$8$1$test-salt$test-hash",
    }),
    recordIssuance: vi.fn().mockResolvedValue({ issuanceId: "issuance-id" }),
  } as unknown as PinIssuanceService;

  return {
    service: new RegistrarService(prisma as unknown as PrismaService, pinIssuance),
    prisma,
    transaction,
    pinIssuance,
  };
}

function courseRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: courseId,
    code: "LSPC",
    title: "Leadership and Staff Planning",
    archivedAt: null,
    ...overrides,
  };
}

function scheduleRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: scheduleId,
    courseId,
    assessmentId,
    startAt: new Date("2026-12-10T10:00:00.000Z"),
    endAt: new Date("2026-12-10T11:00:00.000Z"),
    durationMinutes: 60,
    venue: "CBT Lab",
    lockStatus: "DRAFT" as const,
    course: { id: courseId, code: "LSPC", title: "Leadership and Staff Planning" },
    assessment: {
      id: assessmentId,
      title: "Staff Planning Examination",
      course: { id: courseId, code: "LSPC", title: "Leadership and Staff Planning" },
    },
    ...overrides,
  };
}

describe("RegistrarService", () => {
  it("registers active Students and returns a one-time five-digit PIN", async () => {
    const { service, transaction, pinIssuance } = makeService();
    transaction.user.create.mockResolvedValue({
      id: "candidate-id",
      email: "candidate@example.edu",
      displayName: "Candidate One",
      serviceNumber: "N12345",
      rank: "AB",
      phone: null,
      systemRole: "STUDENT",
      isActive: true,
      accountStatus: "ACTIVE",
      pinHash: "scrypt$32768$8$1$test-salt$test-hash",
      lastLoginAt: null,
      userRoles: [{ role: "STUDENT" }],
    });

    const result = await service.registerStudent(registrar, {
      email: "candidate@example.edu",
      displayName: "Candidate One",
      serviceNumber: "N12345",
      rank: "AB",
    });

    expect(result.pin).toMatch(/^\d{5}$/);
    expect(result.issuanceId).toBe("issuance-id");
    expect(result.user).toMatchObject({ systemRole: "STUDENT", isActive: true, pinIssued: true });
    expect(transaction.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        passwordHash: null,
        passwordSalt: null,
        pinHash: "scrypt$32768$8$1$test-salt$test-hash",
        pinSalt: "test-salt",
        pinDeliveryStatus: "REVEALED_ONCE",
        systemRole: "STUDENT",
        accountStatus: "ACTIVE",
      }),
      include: { userRoles: { select: { role: true } } },
    });
    expect(transaction.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "registrar.student_registered" }),
    });
    expect(pinIssuance.recordIssuance).toHaveBeenCalledWith(
      transaction,
      expect.objectContaining({
        userId: "candidate-id",
        actorId: registrar.id,
        channel: "IN_PERSON_REVEAL",
      }),
    );
    expect(JSON.stringify(transaction.auditEvent.create.mock.calls)).not.toContain(result.pin);
  });

  it("reports duplicate candidate email or service number as a conflict", async () => {
    const { service, transaction } = makeService();
    transaction.user.create.mockRejectedValue({ code: "P2002" });

    await expect(
      service.registerStudent(registrar, {
        email: "candidate@example.edu",
        displayName: "Candidate One",
        serviceNumber: "N12345",
        rank: "AB",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("creates a promotional course catalog entry and audits it", async () => {
    const { service, transaction } = makeService();
    transaction.promotionalCourse.create.mockResolvedValue({
      id: courseId,
      code: "POPC",
      title: "Pre-Officers' Course",
      description: null,
      archivedAt: null,
      createdAt: new Date("2026-08-01T00:00:00.000Z"),
      updatedAt: new Date("2026-08-01T00:00:00.000Z"),
      _count: { subjects: 0, courses: 0 },
    });

    const result = await service.createPromotionalCourse(registrar, {
      code: "POPC",
      title: "Pre-Officers' Course",
    });

    expect(result).toMatchObject({ id: courseId, code: "POPC", subjectCount: 0 });
    expect(transaction.promotionalCourse.create).toHaveBeenCalledOnce();
    expect(transaction.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "registrar.promotional_course_created" }),
    });
  });

  it("creates a dated offering with catalog subjects and sections", async () => {
    const { service, prisma, transaction } = makeService();
    prisma.promotionalCourse.findUnique.mockResolvedValue({
      id: courseId,
      code: "POPC",
      title: "Pre-Officers' Course",
      description: null,
      archivedAt: null,
    });
    prisma.user.findFirst.mockResolvedValue({ id: instructorId });
    transaction.term.create.mockResolvedValue({
      id: termId,
      name: "POPC 1/26",
      startsAt: new Date("2026-09-01T00:00:00.000Z"),
      endsAt: new Date("2026-12-01T00:00:00.000Z"),
    });
    transaction.subject.findMany.mockResolvedValue([
      { id: moduleId, title: "Command and Staff", position: 0 },
    ]);
    transaction.course.create.mockResolvedValue({
      id: courseId,
      termId,
      code: "POPC 1/26",
      title: "Pre-Officers' Course",
      description: null,
      isPromotional: true,
      instructorId,
      promotionalCourseId: courseId,
      offeringYear: 2026,
      offeringNumber: 1,
      archivedAt: null,
      createdAt: new Date("2026-08-01T00:00:00.000Z"),
      updatedAt: new Date("2026-08-01T00:00:00.000Z"),
      term: {
        id: termId,
        name: "POPC 1/26",
        startsAt: new Date("2026-09-01T00:00:00.000Z"),
        endsAt: new Date("2026-12-01T00:00:00.000Z"),
      },
      instructor: null,
      sections: [],
      enrollments: [],
      modules: [],
      _count: { enrollments: 0, sections: 1 },
    });

    const result = await service.createCourseOffering(registrar, courseId, {
      trainingPeriod: {
        startsAt: "2026-09-01T00:00:00.000Z",
        endsAt: "2026-12-01T00:00:00.000Z",
      },
      instructorId,
      sections: [{ name: "Alpha", capacity: 12 }],
    });

    expect(result).toMatchObject({ code: "POPC 1/26", offeringYear: 2026, offeringNumber: 1 });
    expect(transaction.course.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        code: "POPC 1/26",
        offeringYear: 2026,
        offeringNumber: 1,
      }),
      include: expect.anything(),
    });
    expect(transaction.module.createMany).toHaveBeenCalledWith({
      data: [
        {
          courseId,
          title: "Command and Staff",
          position: 0,
          subjectId: moduleId,
        },
      ],
    });
    expect(transaction.section.createMany).toHaveBeenCalledWith({
      data: [{ courseId, name: "Alpha", capacity: 12 }],
    });
    expect(transaction.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "registrar.course_offering_created" }),
    });
  });

  it("summarises KPIs across active promotional courses", async () => {
    const { service, prisma } = makeService();
    prisma.course.findMany.mockResolvedValue([
      {
        id: courseId,
        code: "LSPC",
        title: "Leadership and Staff Planning",
        _count: { enrollments: 4 },
        modules: [
          { id: moduleId, _count: { moduleInstructors: 0 } },
          { id: "other", _count: { moduleInstructors: 2 } },
        ],
      },
    ]);
    prisma.user.count.mockResolvedValue(3);
    prisma.examSchedule.findMany.mockResolvedValue([
      scheduleRecord({
        startAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        endAt: new Date(Date.now() + 25 * 60 * 60 * 1000),
        lockStatus: "APPROVED_LOCKED",
      }),
    ]);

    const result = await service.summary();

    expect(result).toMatchObject({
      activeCourseCount: 1,
      enrolledCandidateCount: 4,
      pendingCandidateCount: 3,
      modulesMissingInstructors: 1,
      examsNext7Days: { total: 1, approvedLocked: 1 },
      activeCourses: [{ id: courseId, enrollmentCount: 4 }],
    });
    expect(result.upcomingExams).toHaveLength(1);
  });

  it("returns active instructors with module workload counts", async () => {
    const { service, prisma } = makeService();
    prisma.user.findMany.mockResolvedValue([
      {
        id: instructorId,
        displayName: "Major Ada",
        rank: "MAJ",
        serviceNumber: "N54321",
        _count: { moduleInstructors: 3 },
      },
    ]);

    const result = await service.eligibleInstructors({});

    expect(result.items[0]).toMatchObject({ id: instructorId, activeModuleCount: 3 });
  });

  it("lists unscheduled assessments as metadata only", async () => {
    const { service, prisma } = makeService();
    prisma.course.findUnique.mockResolvedValue(courseRecord());
    prisma.assessment.findMany.mockResolvedValue([
      {
        id: assessmentId,
        title: "Staff Planning Examination",
        status: "PUBLISHED",
        timeLimitMinutes: 90,
      },
    ]);

    const result = await service.schedulableExams(courseId);

    expect(result.items).toEqual([
      {
        id: assessmentId,
        title: "Staff Planning Examination",
        status: "PUBLISHED",
        timeLimitMinutes: 90,
      },
    ]);
    expect(prisma.assessment.findMany).toHaveBeenCalledWith({
      where: { courseId, examSchedules: { none: { courseId } } },
      select: expect.anything(),
      orderBy: { title: "asc" },
    });
  });

  it("creates exam schedules only for assessments in the course", async () => {
    const { service, prisma, transaction } = makeService();
    prisma.course.findUnique.mockResolvedValue(courseRecord());
    prisma.assessment.findUnique.mockResolvedValue({ id: assessmentId, courseId });
    transaction.examSchedule.create.mockResolvedValue(scheduleRecord());
    prisma.examSchedule.findMany.mockResolvedValue([scheduleRecord()]);

    const result = await service.createExamSchedule(registrar, courseId, {
      assessmentId,
      startAt: "2026-12-10T10:00:00.000Z",
      endAt: "2026-12-10T11:00:00.000Z",
      durationMinutes: 60,
      venue: "CBT Lab",
    });

    expect(result).toMatchObject({ id: scheduleId, assessmentId });
    expect(transaction.examSchedule.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ courseId, assessmentId }),
    });
    expect(transaction.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "registrar.exam_schedule_created" }),
    });
  });

  it("rejects assessments that belong to a different course", async () => {
    const { service, prisma } = makeService();
    prisma.course.findUnique.mockResolvedValue(courseRecord());
    prisma.assessment.findUnique.mockResolvedValue({ id: assessmentId, courseId: "other-course" });

    await expect(
      service.createExamSchedule(registrar, courseId, {
        assessmentId,
        startAt: "2026-12-10T10:00:00.000Z",
        endAt: "2026-12-10T11:00:00.000Z",
        durationMinutes: 60,
        venue: "CBT Lab",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("returns course subjects and assigned instructor metadata", async () => {
    const { service, prisma } = makeService();
    prisma.course.findUnique.mockResolvedValue(courseRecord());
    prisma.module.findMany.mockResolvedValue([
      {
        id: moduleId,
        title: "Command and Staff",
        position: 0,
        moduleInstructors: [
          {
            instructor: {
              id: instructorId,
              displayName: "Major Ada",
              rank: "MAJ",
              serviceNumber: "N54321",
            },
          },
        ],
      },
    ]);

    const result = await service.listCourseAssignments(courseId);

    expect(result.course).toEqual({
      id: courseId,
      code: "LSPC",
      title: "Leadership and Staff Planning",
    });
    expect(result.modules[0].instructors[0]).toMatchObject({ id: instructorId });
  });

  it("rejects instructor changes for archived courses", async () => {
    const { service, prisma } = makeService();
    prisma.course.findUnique.mockResolvedValue(courseRecord({ archivedAt: new Date() }));

    await expect(
      service.replaceModuleInstructors(registrar, courseId, moduleId, { instructorIds: [] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects inactive or non-instructor users", async () => {
    const { service, prisma } = makeService();
    prisma.course.findUnique.mockResolvedValue(courseRecord());
    prisma.module.findFirst.mockResolvedValue({ id: moduleId });
    prisma.user.findMany.mockResolvedValue([]);

    await expect(
      service.replaceModuleInstructors(registrar, courseId, moduleId, {
        instructorIds: [instructorId],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("replaces course subject instructors atomically and audits the change", async () => {
    const { service, prisma, transaction } = makeService();
    prisma.course.findUnique.mockResolvedValue(courseRecord());
    prisma.module.findFirst.mockResolvedValue({ id: moduleId });
    prisma.user.findMany.mockResolvedValue([{ id: instructorId }]);
    prisma.module.findMany.mockResolvedValue([]);

    await service.replaceModuleInstructors(registrar, courseId, moduleId, {
      instructorIds: [instructorId],
    });

    expect(transaction.moduleInstructor.deleteMany).toHaveBeenCalledWith({ where: { moduleId } });
    expect(transaction.moduleInstructor.createMany).toHaveBeenCalledWith({
      data: [{ moduleId, instructorId }],
    });
    expect(transaction.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "registrar.module_instructors_replaced" }),
    });
  });

  it("marks schedules less than four hours apart for the same course as conflicting", async () => {
    const { service, prisma } = makeService();
    prisma.examSchedule.findMany.mockResolvedValue([
      scheduleRecord(),
      scheduleRecord({
        id: "88888888-8888-4888-8888-888888888888",
        startAt: new Date("2026-12-10T13:00:00.000Z"),
        endAt: new Date("2026-12-10T14:00:00.000Z"),
      }),
    ]);

    const result = await service.listExamSchedules();

    expect(result.items.every(({ hasConflict }) => hasConflict)).toBe(true);
    expect(result.items[0].conflictsWith).toEqual(["88888888-8888-4888-8888-888888888888"]);
  });

  it("requires a reason to reschedule a locked exam within two hours", async () => {
    const { service, prisma } = makeService();
    const startAt = new Date(Date.now() + 60 * 60 * 1000);
    const existing = {
      id: scheduleId,
      startAt,
      endAt: new Date(startAt.getTime() + 60 * 60 * 1000),
      durationMinutes: 60,
      venue: "CBT Lab",
      lockStatus: "APPROVED_LOCKED" as const,
      course: { id: courseId, archivedAt: null },
    };
    prisma.examSchedule.findUnique.mockResolvedValue(existing);
    prisma.examSchedule.findMany.mockResolvedValue([scheduleRecord()]);
    const input = updateExamScheduleSchema.parse({
      startAt: new Date(startAt.getTime() + 30 * 60 * 1000).toISOString(),
      endAt: new Date(startAt.getTime() + 90 * 60 * 1000).toISOString(),
      durationMinutes: 60,
      venue: "CBT Lab 2",
    });
    const { reason: _reason, ...withoutReason } = input;
    prisma.$transaction.mockImplementationOnce(async (arg: unknown) => {
      const tx = {
        examSchedule: {
          findUnique: vi.fn().mockResolvedValue(existing),
          update: vi.fn(),
        },
        auditEvent: { create: vi.fn() },
      };
      return (arg as unknown as (transaction: unknown) => unknown)(tx);
    });

    await expect(
      service.updateExamSchedule(registrar, scheduleId, withoutReason),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("updates schedule fields and writes an audit event without changing lock status", async () => {
    const { service, prisma } = makeService();
    const existing = {
      id: scheduleId,
      startAt: new Date("2026-12-10T10:00:00.000Z"),
      endAt: new Date("2026-12-10T11:00:00.000Z"),
      durationMinutes: 60,
      venue: "CBT Lab",
      lockStatus: "DRAFT" as const,
      course: { id: courseId, archivedAt: null },
    };
    prisma.examSchedule.findUnique.mockResolvedValue(existing);
    prisma.examSchedule.findMany.mockResolvedValue([scheduleRecord()]);
    const tx = {
      examSchedule: {
        findUnique: vi.fn().mockResolvedValue(existing),
        update: vi.fn().mockResolvedValue({}),
      },
      auditEvent: { create: vi.fn().mockResolvedValue({}) },
    };
    prisma.$transaction.mockImplementationOnce(async (arg: unknown) =>
      (arg as unknown as (transaction: unknown) => unknown)(tx),
    );

    const input = updateExamScheduleSchema.parse({
      startAt: "2026-12-10T12:00:00.000Z",
      endAt: "2026-12-10T13:00:00.000Z",
      durationMinutes: 60,
      venue: "CBT Lab 2",
    });

    await service.updateExamSchedule(registrar, scheduleId, input);

    expect(tx.examSchedule.update).toHaveBeenCalledWith({
      where: { id: scheduleId },
      data: {
        startAt: new Date("2026-12-10T12:00:00.000Z"),
        endAt: new Date("2026-12-10T13:00:00.000Z"),
        durationMinutes: 60,
        venue: "CBT Lab 2",
      },
    });
    expect(tx.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "registrar.exam_schedule_updated" }),
    });
  });

  it("keeps exam lock status read-only in schedule update input", () => {
    expect(
      updateExamScheduleSchema.safeParse({
        startAt: "2026-12-10T12:00:00.000Z",
        endAt: "2026-12-10T13:00:00.000Z",
        durationMinutes: 60,
        venue: "CBT Lab",
        lockStatus: "APPROVED_LOCKED",
      }).success,
    ).toBe(false);
  });

  it("rejects schedule changes for archived courses", async () => {
    const { service, prisma } = makeService();
    prisma.examSchedule.findUnique.mockResolvedValue({
      id: scheduleId,
      startAt: new Date("2026-12-10T10:00:00.000Z"),
      endAt: new Date("2026-12-10T11:00:00.000Z"),
      durationMinutes: 60,
      venue: "CBT Lab",
      lockStatus: "DRAFT",
      course: { id: courseId, archivedAt: new Date() },
    });

    await expect(
      service.updateExamSchedule(registrar, scheduleId, {
        startAt: "2026-12-10T12:00:00.000Z",
        endAt: "2026-12-10T13:00:00.000Z",
        durationMinutes: 60,
        venue: "CBT Lab",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("returns not found when the course does not exist", async () => {
    const { service, prisma } = makeService();
    prisma.course.findUnique.mockResolvedValue(null);

    await expect(service.listCourseAssignments(courseId)).rejects.toBeInstanceOf(NotFoundException);
  });
});

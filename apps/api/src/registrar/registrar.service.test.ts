import type { AuthUser } from "@enc/contracts";
import { updateExamScheduleSchema } from "@enc/contracts";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import { RegistrarService } from "./registrar.service.js";

const intakeId = "11111111-1111-4111-8111-111111111111";
const courseId = "22222222-2222-4222-8222-222222222222";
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
    intake: { findUnique: vi.fn() },
    intakeModuleInstructor: {
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    examSchedule: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    auditEvent: { create: vi.fn().mockResolvedValue({}) },
  };
  const prisma = {
    intake: { findUnique: vi.fn() },
    module: { findMany: vi.fn(), findFirst: vi.fn() },
    user: { findMany: vi.fn() },
    examSchedule: { findMany: vi.fn(), findUnique: vi.fn() },
    $transaction: vi.fn(async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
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
    course: { id: courseId, code: "LSPC", title: "Leadership and Staff Planning" },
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

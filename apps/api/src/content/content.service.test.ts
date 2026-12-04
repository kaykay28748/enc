import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { CourseAccessService } from "../courses/course-access.service.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import { ContentService } from "./content.service.js";

const actor = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "admin@example.edu",
  displayName: "Admin",
  systemRole: "ADMIN" as const,
  isActive: true,
  lastLoginAt: null,
};

const courseId = "22222222-2222-4222-8222-222222222222";
const moduleId = "33333333-3333-4333-8333-333333333333";
const lessonId = "44444444-4444-4444-8444-444444444444";

function makeService(overrides: Record<string, unknown> = {}) {
  const tx = {
    module: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findMany: vi.fn(),
    },
    lesson: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
      findMany: vi.fn(),
    },
    auditEvent: { create: vi.fn() },
  };
  const prisma = {
    module: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    lesson: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    course: { findUnique: vi.fn(), findFirst: vi.fn() },
    $transaction: vi.fn(async (cb: (t: typeof tx) => unknown) => cb(tx)),
    ...overrides,
  };
  const courseAccess = {
    assertCanManage: vi
      .fn()
      .mockResolvedValue({ id: courseId, code: "CS-101", title: "CS", instructorId: "x" }),
  };
  return {
    service: new ContentService(
      prisma as unknown as PrismaService,
      courseAccess as unknown as CourseAccessService,
    ),
    prisma,
    tx,
    courseAccess,
  };
}

describe("ContentService", () => {
  it("lists published-only content for students", async () => {
    const { service, prisma } = makeService();
    prisma.course.findFirst.mockResolvedValue({ id: courseId });
    prisma.module.findMany.mockResolvedValue([
      {
        id: moduleId,
        courseId,
        title: "Module 1",
        position: 0,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        lessons: [],
      },
      {
        id: "55555555-5555-4555-8555-555555555555",
        courseId,
        title: "Module 2",
        position: 1,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        lessons: [
          {
            id: lessonId,
            moduleId: "55555555-5555-4555-8555-555555555555",
            title: "Published lesson",
            content: "Hello",
            status: "PUBLISHED",
            position: 0,
            createdAt: new Date("2026-01-01T00:00:00Z"),
            updatedAt: new Date("2026-01-01T00:00:00Z"),
          },
        ],
      },
    ]);

    const result = await service.listModules({ ...actor, systemRole: "STUDENT" }, courseId);

    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toBe("Module 2");
  });

  it("rejects reorder when ids do not match exactly", async () => {
    const { service, prisma } = makeService();
    prisma.module.findMany.mockResolvedValue([{ id: moduleId }]);

    await expect(
      service.reorderModules(actor, courseId, {
        moduleIds: ["66666666-6666-4666-8666-666666666666"],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("creates a lesson after the last position", async () => {
    const { service, prisma, tx } = makeService();
    prisma.module.findUnique.mockResolvedValue({
      id: moduleId,
      courseId,
      title: "Module 1",
      position: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
      lessons: [],
    });
    tx.lesson.findFirst.mockResolvedValue({ position: 2 });
    tx.lesson.create.mockResolvedValue({
      id: lessonId,
      moduleId,
      title: "Lesson",
      content: "Body",
      status: "DRAFT",
      position: 3,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-01T00:00:00Z"),
    });

    const lesson = await service.createLesson(actor, courseId, moduleId, {
      title: "Lesson",
      content: "Body",
      status: "DRAFT",
    });

    expect(lesson.position).toBe(3);
    expect(tx.lesson.create).toHaveBeenCalled();
  });

  it("throws when module is missing", async () => {
    const { service, prisma } = makeService();
    prisma.module.findUnique.mockResolvedValue(null);

    await expect(
      service.updateModule(actor, courseId, moduleId, { title: "X" }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("blocks student content management", async () => {
    const { service, courseAccess } = makeService();
    courseAccess.assertCanManage.mockRejectedValue(new ForbiddenException("no"));

    await expect(
      service.createModule({ ...actor, systemRole: "STUDENT" }, courseId, { title: "M" }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

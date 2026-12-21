import type { AuthUser } from "@enc/contracts";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { CourseAccessService } from "../courses/course-access.service.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import { SectionsService } from "./sections.service.js";

const courseId = "11111111-1111-4111-8111-111111111111";
const sectionId = "22222222-2222-4222-8222-222222222222";
const instructorId = "33333333-3333-4333-8333-333333333333";

const instructor: AuthUser = {
  id: instructorId,
  email: "instructor@example.edu",
  displayName: "Instructor",
  systemRole: "INSTRUCTOR" as const,
  roles: ["INSTRUCTOR"] as any,
  permissions: [
    "course:read",
    "content:read",
    "content:manage",
    "assessment:read",
    "assessment:manage",
    "grade:read",
    "grade:manage",
  ] as any,
  isActive: true,
  lastLoginAt: null,
};

function sectionRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: sectionId,
    courseId,
    name: "Lab A",
    createdAt: new Date("2026-08-01T00:00:00.000Z"),
    updatedAt: new Date("2026-08-01T00:00:00.000Z"),
    _count: { enrollments: 0 },
    ...overrides,
  };
}

function createService() {
  const prisma = {
    section: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn().mockResolvedValue({}),
    },
    auditEvent: {
      create: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn((operation: Promise<unknown>[] | ((transaction: unknown) => unknown)) =>
      Array.isArray(operation) ? Promise.all(operation) : operation(prisma),
    ),
  };
  const courseAccess = {
    assertCanManage: vi.fn().mockResolvedValue({
      id: courseId,
      code: "CS-101",
      title: "Introduction to Computer Science",
      instructorId,
    }),
  };

  return {
    service: new SectionsService(
      prisma as unknown as PrismaService,
      courseAccess as unknown as CourseAccessService,
    ),
    prisma,
    courseAccess,
  };
}

describe("SectionsService", () => {
  it("lists sections for a course manager", async () => {
    const { service, prisma, courseAccess } = createService();
    prisma.section.findMany.mockResolvedValue([sectionRecord()]);

    const result = await service.list(instructor, courseId);

    expect(courseAccess.assertCanManage).toHaveBeenCalledWith(instructor, courseId);
    expect(prisma.section.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { courseId }, orderBy: { name: "asc" } }),
    );
    expect(result.items[0]).toMatchObject({ id: sectionId, name: "Lab A", enrollmentCount: 0 });
  });

  it("creates a section and audits it", async () => {
    const { service, prisma, courseAccess } = createService();
    prisma.section.create.mockResolvedValue(sectionRecord());

    const result = await service.create(instructor, courseId, { name: "Lab A" });

    expect(courseAccess.assertCanManage).toHaveBeenCalledWith(instructor, courseId);
    expect(prisma.section.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { courseId, name: "Lab A", capacity: null } }),
    );
    expect(prisma.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: "section.created" }) }),
    );
    expect(result.id).toBe(sectionId);
  });

  it("rejects duplicate section names", async () => {
    const { service, prisma } = createService();
    prisma.section.create.mockRejectedValue({ code: "P2002" });

    await expect(service.create(instructor, courseId, { name: "Lab A" })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it("prevents deleting a section with enrollments", async () => {
    const { service, prisma } = createService();
    prisma.section.findUnique.mockResolvedValue(sectionRecord({ _count: { enrollments: 2 } }));

    await expect(service.remove(instructor, courseId, sectionId)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.section.delete).not.toHaveBeenCalled();
  });
});

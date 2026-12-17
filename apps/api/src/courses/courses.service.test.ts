import type { AuthUser } from "@enc/contracts";
import { ConflictException, ForbiddenException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import { CoursesService } from "./courses.service.js";

const termId = "11111111-1111-4111-8111-111111111111";
const courseId = "22222222-2222-4222-8222-222222222222";
const adminId = "33333333-3333-4333-8333-333333333333";
const instructorId = "44444444-4444-4444-8444-444444444444";
const otherInstructorId = "55555555-5555-4555-8555-555555555555";

const admin: AuthUser = {
  id: adminId,
  email: "admin@example.edu",
  displayName: "Admin",
  systemRole: "ADMIN" as const,
  roles: ["ADMIN", "SYSTEM_ADMIN"] as any,
  permissions: ["user:read", "user:manage", "role:assign", "audit:read", "system:configure"] as any,
  isActive: true,
  lastLoginAt: null,
};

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

const student: AuthUser = {
  id: "66666666-6666-4666-8666-666666666666",
  email: "student@example.edu",
  displayName: "Student",
  systemRole: "STUDENT" as const,
  roles: ["STUDENT"] as any,
  permissions: ["course:read", "content:read", "assessment:read", "grade:read"] as any,
  isActive: true,
  lastLoginAt: null,
};

function createService() {
  const prisma = {
    course: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn(),
      update: vi.fn(),
    },
    term: {
      findUnique: vi.fn().mockResolvedValue({ id: termId }),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: instructorId,
        isActive: true,
        systemRole: "INSTRUCTOR",
      }),
    },
    auditEvent: {
      create: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn((operation: Promise<unknown>[] | ((transaction: unknown) => unknown)) =>
      Array.isArray(operation) ? Promise.all(operation) : operation(prisma),
    ),
  };

  return {
    service: new CoursesService(prisma as unknown as PrismaService),
    prisma,
  };
}

function courseRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: courseId,
    termId,
    code: "CS-101",
    title: "Introduction to Computer Science",
    description: null,
    instructorId,
    createdAt: new Date("2026-08-01T00:00:00.000Z"),
    updatedAt: new Date("2026-08-01T00:00:00.000Z"),
    term: {
      id: termId,
      name: "Fall 2026",
      startsAt: new Date("2026-08-15T00:00:00.000Z"),
      endsAt: new Date("2026-12-20T00:00:00.000Z"),
    },
    instructor: {
      id: instructorId,
      displayName: "Instructor",
      email: "instructor@example.edu",
    },
    _count: {
      sections: 0,
      enrollments: 0,
    },
    enrollments: [],
    modules: [],
    sections: [],
    ...overrides,
  };
}

describe("CoursesService", () => {
  it("lists only active enrollments for students", async () => {
    const { service, prisma } = createService();

    await service.list(student, { page: 1, pageSize: 20, includeArchived: false });

    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          archivedAt: null,
          term: { archivedAt: null },
          enrollments: {
            some: {
              userId: student.id,
              status: "ACTIVE",
              role: "STUDENT",
            },
          },
        },
      }),
    );
  });

  it("filters course listings by promotional-course status", async () => {
    const { service, prisma } = createService();

    await service.list(admin, {
      page: 1,
      pageSize: 20,
      isPromotional: true,
    });

    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ isPromotional: true }),
      }),
    );
  });

  it("limits instructors to courses they teach", async () => {
    const { service, prisma } = createService();

    await service.list(instructor, { page: 1, pageSize: 20, includeArchived: false });

    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          archivedAt: null,
          term: { archivedAt: null },
          OR: [
            { instructorId: instructor.id },
            {
              enrollments: {
                some: {
                  userId: instructor.id,
                  status: "ACTIVE",
                  role: "INSTRUCTOR",
                },
              },
            },
            {
              modules: {
                some: {
                  moduleInstructors: {
                    some: {
                      instructorId: instructor.id,
                    },
                  },
                },
              },
            },
          ],
        },
      }),
    );
  });

  it("keeps instructor visibility restrictions when a search filter is applied", async () => {
    const { service, prisma } = createService();

    await service.list(instructor, {
      q: "leadership",
      page: 1,
      pageSize: 20,
      includeArchived: false,
    });

    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          archivedAt: null,
          term: { archivedAt: null },
          OR: expect.arrayContaining([
            { instructorId: instructor.id },
            expect.objectContaining({ enrollments: expect.any(Object) }),
          ]),
          AND: [
            {
              OR: [
                { code: { contains: "leadership", mode: "insensitive" } },
                { title: { contains: "leadership", mode: "insensitive" } },
              ],
            },
          ],
        },
      }),
    );
  });

  it("prevents instructors from creating courses for someone else", async () => {
    const { service, prisma } = createService();

    await expect(
      service.create(instructor, {
        termId,
        code: "CS-101",
        title: "Introduction to Computer Science",
        instructorId: otherInstructorId,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.course.create).not.toHaveBeenCalled();
  });

  it("creates an admin course assigned to an active instructor", async () => {
    const { service, prisma } = createService();
    vi.mocked(prisma.course.create).mockResolvedValue(courseRecord() as never);

    const result = await service.create(admin, {
      termId,
      code: "CS-101",
      title: "Introduction to Computer Science",
      instructorId,
    });

    expect(prisma.course.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          termId,
          code: "CS-101",
          title: "Introduction to Computer Science",
          description: null,
          instructorId,
        },
      }),
    );
    expect(result).toMatchObject({
      id: courseId,
      code: "CS-101",
      instructorId,
      sectionCount: 0,
      enrollmentCount: 0,
    });
  });

  it("rejects duplicate course codes", async () => {
    const { service, prisma } = createService();
    vi.mocked(prisma.course.create).mockRejectedValue({ code: "P2002" });

    await expect(
      service.create(admin, {
        termId,
        code: "CS-101",
        title: "Introduction to Computer Science",
        instructorId,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("prevents instructors from reassigning a course", async () => {
    const { service, prisma } = createService();
    vi.mocked(prisma.course.findUnique).mockResolvedValue(courseRecord() as never);

    await expect(
      service.update(instructor, courseId, {
        termId,
        code: "CS-101",
        title: "Introduction to Computer Science",
        instructorId: otherInstructorId,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.course.update).not.toHaveBeenCalled();
  });
});

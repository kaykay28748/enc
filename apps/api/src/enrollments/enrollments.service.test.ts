import type { AuthUser } from "@enc/contracts";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { CourseAccessService } from "../courses/course-access.service.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import { EnrollmentsService } from "./enrollments.service.js";

const courseId = "11111111-1111-4111-8111-111111111111";
const otherCourseId = "22222222-2222-4222-8222-222222222222";
const enrollmentId = "33333333-3333-4333-8333-333333333333";
const studentId = "44444444-4444-4444-8444-444444444444";
const instructorId = "55555555-5555-4555-8555-555555555555";
const sectionId = "66666666-6666-4666-8666-666666666666";

const admin: AuthUser = {
  id: "77777777-7777-4777-8777-777777777777",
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
  id: studentId,
  email: "student@example.edu",
  displayName: "Student",
  systemRole: "STUDENT" as const,
  roles: ["STUDENT"] as any,
  permissions: ["course:read", "content:read", "assessment:read", "grade:read"] as any,
  isActive: true,
  lastLoginAt: null,
};

function enrollmentRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: enrollmentId,
    courseId,
    userId: studentId,
    sectionId: null,
    role: "STUDENT",
    status: "ACTIVE",
    createdAt: new Date("2026-08-01T00:00:00.000Z"),
    updatedAt: new Date("2026-08-01T00:00:00.000Z"),
    user: {
      id: studentId,
      displayName: "Student",
      email: "student@example.edu",
      systemRole: "STUDENT",
    },
    section: null,
    ...overrides,
  };
}

function createService() {
  const prisma = {
    enrollment: {
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
    },
    section: {
      findUnique: vi.fn(),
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
    assertCanManageEnrollments: vi.fn().mockResolvedValue({
      id: courseId,
      code: "CS-101",
      title: "Introduction to Computer Science",
      instructorId,
    }),
  };

  return {
    service: new EnrollmentsService(
      prisma as unknown as PrismaService,
      courseAccess as unknown as CourseAccessService,
    ),
    prisma,
    courseAccess,
  };
}

describe("EnrollmentsService", () => {
  it("filters a course roster by status, role, and user search", async () => {
    const { service, prisma, courseAccess } = createService();
    prisma.enrollment.findMany.mockResolvedValue([enrollmentRecord()]);
    prisma.enrollment.count.mockResolvedValue(1);

    const result = await service.list(instructor, courseId, {
      q: "ada",
      status: "ACTIVE",
      role: "STUDENT",
      page: 1,
      pageSize: 20,
    });

    expect(courseAccess.assertCanManage).toHaveBeenCalledWith(instructor, courseId);
    expect(prisma.enrollment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          courseId,
          status: "ACTIVE",
          role: "STUDENT",
          user: {
            OR: [
              { displayName: { contains: "ada", mode: "insensitive" } },
              { email: { contains: "ada", mode: "insensitive" } },
            ],
          },
        },
      }),
    );
    expect(result.total).toBe(1);
  });

  it("finds active and pending users who are not already enrolled", async () => {
    const { service, prisma } = createService();

    await service.candidates(admin, courseId, { q: "student" });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ isActive: true }, { accountStatus: "PENDING" }],
          enrollments: { none: { courseId } },
          AND: [
            {
              OR: [
                { displayName: { contains: "student", mode: "insensitive" } },
                { email: { contains: "student", mode: "insensitive" } },
                { serviceNumber: { contains: "student", mode: "insensitive" } },
                { rank: { contains: "student", mode: "insensitive" } },
              ],
            },
          ],
        },
      }),
    );
  });

  it("allows pending candidate accounts to be enrolled as students", async () => {
    const { service, prisma } = createService();
    prisma.user.findUnique.mockResolvedValue({
      id: studentId,
      displayName: "Student",
      isActive: false,
      accountStatus: "PENDING",
      systemRole: "STUDENT",
    });
    prisma.enrollment.create.mockResolvedValue(
      enrollmentRecord({
        user: { displayName: "Student", email: "student@example.edu", systemRole: "STUDENT" },
      }),
    );

    await expect(
      service.create(admin, courseId, { userId: studentId, role: "STUDENT" }),
    ).resolves.toMatchObject({ userId: studentId });
  });

  it("rejects inactive users", async () => {
    const { service, prisma } = createService();
    prisma.user.findUnique.mockResolvedValue({
      id: studentId,
      displayName: "Student",
      isActive: false,
      systemRole: "STUDENT",
    });

    await expect(
      service.create(admin, courseId, { userId: studentId, role: "STUDENT" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.enrollment.create).not.toHaveBeenCalled();
  });

  it("prevents students from being enrolled as course instructors", async () => {
    const { service, prisma } = createService();
    prisma.user.findUnique.mockResolvedValue({
      id: studentId,
      displayName: "Student",
      isActive: true,
      systemRole: "STUDENT",
    });

    await expect(
      service.create(admin, courseId, { userId: studentId, role: "INSTRUCTOR" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects sections from another course", async () => {
    const { service, prisma } = createService();
    prisma.user.findUnique.mockResolvedValue({
      id: studentId,
      displayName: "Student",
      isActive: true,
      systemRole: "STUDENT",
    });
    prisma.section.findUnique.mockResolvedValue({ courseId: otherCourseId });

    await expect(
      service.create(admin, courseId, {
        userId: studentId,
        role: "STUDENT",
        sectionId,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects duplicate enrollments", async () => {
    const { service, prisma } = createService();
    prisma.user.findUnique.mockResolvedValue({
      id: studentId,
      displayName: "Student",
      isActive: true,
      systemRole: "STUDENT",
    });
    prisma.enrollment.create.mockRejectedValue({ code: "P2002" });

    await expect(
      service.create(admin, courseId, { userId: studentId, role: "STUDENT" }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("deactivates an enrollment", async () => {
    const { service, prisma } = createService();
    prisma.enrollment.findUnique.mockResolvedValue(enrollmentRecord());
    prisma.enrollment.update.mockResolvedValue(
      enrollmentRecord({ status: "INACTIVE", updatedAt: new Date("2026-09-01T00:00:00.000Z") }),
    );

    const result = await service.update(admin, courseId, enrollmentId, {
      sectionId: null,
      role: "STUDENT",
      status: "INACTIVE",
    });

    expect(prisma.enrollment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { sectionId: null, role: "STUDENT", status: "INACTIVE" },
      }),
    );
    expect(result.status).toBe("INACTIVE");
  });

  it("does not report enrollment success when the audit write fails", async () => {
    const { service, prisma } = createService();
    prisma.user.findUnique.mockResolvedValue({
      id: studentId,
      displayName: "Student",
      isActive: true,
      systemRole: "STUDENT",
    });
    prisma.enrollment.create.mockResolvedValue(enrollmentRecord());
    prisma.auditEvent.create.mockRejectedValue(new Error("audit store unavailable"));

    await expect(
      service.create(admin, courseId, { userId: studentId, role: "STUDENT" }),
    ).rejects.toThrow("audit store unavailable");
  });

  it("uses the admin-only enrollment policy for candidate and write operations", async () => {
    const { service, courseAccess } = createService();
    courseAccess.assertCanManageEnrollments.mockRejectedValue(new Error("not allowed"));

    await expect(service.candidates(instructor, courseId, {})).rejects.toThrow("not allowed");
    await expect(
      service.create(instructor, courseId, { userId: studentId, role: "STUDENT" }),
    ).rejects.toThrow("not allowed");

    expect(courseAccess.assertCanManageEnrollments).toHaveBeenCalledWith(instructor, courseId);
  });

  it("scopes instructor summary counts to their courses", async () => {
    const { service, prisma } = createService();
    prisma.enrollment.count.mockResolvedValue(4);

    const result = await service.summary(instructor);

    expect(prisma.enrollment.count).toHaveBeenCalledWith({
      where: {
        status: "ACTIVE",
        course: {
          OR: [
            { instructorId },
            {
              enrollments: {
                some: { userId: instructorId, status: "ACTIVE", role: "INSTRUCTOR" },
              },
            },
          ],
        },
      },
    });
    expect(result.activeEnrollments).toBe(4);
  });

  it("counts only the student's own active enrollments", async () => {
    const { service, prisma } = createService();
    prisma.enrollment.count.mockResolvedValue(2);

    const result = await service.summary(student);

    expect(prisma.enrollment.count).toHaveBeenCalledWith({
      where: { status: "ACTIVE", userId: studentId },
    });
    expect(result.activeEnrollments).toBe(2);
  });

  it("counts all active enrollments for admins", async () => {
    const { service, prisma } = createService();
    prisma.enrollment.count.mockResolvedValue(8);

    const result = await service.summary(admin);

    expect(prisma.enrollment.count).toHaveBeenCalledWith({ where: { status: "ACTIVE" } });
    expect(result.activeEnrollments).toBe(8);
  });
});

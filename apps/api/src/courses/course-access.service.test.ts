import type { AuthUser } from "@enc/contracts";
import { ForbiddenException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import { CourseAccessService } from "./course-access.service.js";

const courseId = "11111111-1111-4111-8111-111111111111";
const instructorId = "22222222-2222-4222-8222-222222222222";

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

function createService(
  enrollment: { id: string } | null = null,
  moduleAssignment: { id: string } | null = null,
) {
  const prisma = {
    course: {
      findUnique: vi.fn().mockResolvedValue({
        id: courseId,
        code: "ENC-101",
        title: "Leadership",
        instructorId: "33333333-3333-4333-8333-333333333333",
        archivedAt: null,
      }),
    },
    enrollment: {
      findFirst: vi.fn().mockResolvedValue(enrollment),
    },
    moduleInstructor: {
      findFirst: vi.fn().mockResolvedValue(moduleAssignment),
    },
  };

  return new CourseAccessService(prisma as unknown as PrismaService);
}

describe("CourseAccessService", () => {
  it("allows an active co-instructor to access course teaching tools", async () => {
    const service = createService({ id: "44444444-4444-4444-8444-444444444444" });

    await expect(service.assertCanManage(instructor, courseId)).resolves.toMatchObject({
      id: courseId,
      instructorId: "33333333-3333-4333-8333-333333333333",
    });
  });

  it("allows a registrar-assigned module instructor to access course teaching tools", async () => {
    const service = createService(null, { id: "55555555-5555-4555-8555-555555555555" });
    await expect(service.assertCanManage(instructor, courseId)).resolves.toMatchObject({
      id: courseId,
    });
  });

  it("does not allow instructors to change official enrollments", async () => {
    const service = createService({ id: "44444444-4444-4444-8444-444444444444" });

    await expect(service.assertCanManageEnrollments(instructor, courseId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("denies teaching-tool access when the instructor is neither owner nor co-instructor", async () => {
    const service = createService();

    await expect(service.assertCanManage(instructor, courseId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});

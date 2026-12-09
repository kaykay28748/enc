import { NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { CourseAccessService } from "../courses/course-access.service.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import { AssignmentsService } from "./assignments.service.js";

const actor = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "student@example.edu",
  displayName: "Student",
  systemRole: "STUDENT" as const,
  roles: ["STUDENT"  ] as any,
  permissions: ["course:read", "content:read", "assessment:read", "grade:read" ] as any,
  isActive: true,
  lastLoginAt: null,
};
const courseId = "22222222-2222-4222-8222-222222222222";
const itemId = "33333333-3333-4333-8333-333333333333";

function makeService() {
  const tx = {
    gradebookItem: { update: vi.fn() },
    auditEvent: { create: vi.fn() },
  };
  const prisma = {
    gradebookItem: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
  };
  const courseAccess = {
    assertCanAccess: vi.fn().mockResolvedValue({ id: courseId }),
    assertCanManage: vi
      .fn()
      .mockResolvedValue({ id: courseId, code: "CS-101", title: "CS", instructorId: "x" }),
    assertCanManageGrades: vi
      .fn()
      .mockResolvedValue({ id: courseId, code: "CS-101", title: "CS", instructorId: "x" }),
    assertCanReadGrades: vi
      .fn()
      .mockResolvedValue({ id: courseId, code: "CS-101", title: "CS", instructorId: "x" }),
  };
  const service = new AssignmentsService(
    prisma as unknown as PrismaService,
    courseAccess as unknown as CourseAccessService,
  );
  return { service, prisma, tx, courseAccess };
}

describe("AssignmentsService gradebook visibility", () => {
  it("returns only released items and the current student's grade", async () => {
    const { service, prisma } = makeService();
    const gradedAt = new Date("2026-12-01T10:00:00.000Z");
    prisma.gradebookItem.findMany.mockResolvedValue([
      {
        id: itemId,
        title: "Quiz 1",
        points: 10,
        assignment: null,
        grades: [{ score: 8, feedback: "Good work", updatedAt: gradedAt }],
      },
    ]);

    await expect(service.studentGradebook(actor, courseId)).resolves.toEqual({
      items: [
        {
          id: itemId,
          title: "Quiz 1",
          points: 10,
          dueAt: null,
          score: 8,
          feedback: "Good work",
          gradedAt: gradedAt.toISOString(),
        },
      ],
    });
    expect(prisma.gradebookItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { courseId, releasedToStudents: true },
        include: expect.objectContaining({
          grades: expect.objectContaining({ where: { studentId: actor.id } }),
        }),
      }),
    );
  });

  it("updates release status only for an item in the requested course", async () => {
    const { service, prisma, tx } = makeService();
    prisma.gradebookItem.findFirst.mockResolvedValue({ id: itemId, title: "Quiz 1" });

    await service.updateGradebookItemVisibility(actor, courseId, itemId, {
      releasedToStudents: false,
    });

    expect(prisma.gradebookItem.findFirst).toHaveBeenCalledWith({
      where: { id: itemId, courseId },
      select: { id: true, title: true },
    });
    expect(tx.gradebookItem.update).toHaveBeenCalledWith({
      where: { id: itemId },
      data: { releasedToStudents: false },
    });
    expect(tx.auditEvent.create).toHaveBeenCalled();
  });

  it("rejects a gradebook item that does not belong to the course", async () => {
    const { service, prisma, tx } = makeService();
    prisma.gradebookItem.findFirst.mockResolvedValue(null);

    await expect(
      service.updateGradebookItemVisibility(actor, courseId, itemId, {
        releasedToStudents: true,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.gradebookItem.update).not.toHaveBeenCalled();
  });
});





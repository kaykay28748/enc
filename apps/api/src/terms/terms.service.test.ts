import type { AuthUser } from "@enc/contracts";
import { ConflictException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import { TermsService } from "./terms.service.js";

const termId = "11111111-1111-4111-8111-111111111111";
const admin: AuthUser = {
  id: "33333333-3333-4333-8333-333333333333",
  email: "admin@example.edu",
  displayName: "Admin",
  systemRole: "ADMIN" as const,
  roles: ["ADMIN","SYSTEM_ADMIN"  ] as any,
  permissions: ["user:read","user:manage","role:assign","audit:read","system:configure" ] as any,
  isActive: true,
  lastLoginAt: null,
};

function createService() {
  const prisma = {
    term: {
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    course: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    auditEvent: {
      create: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn((operation: Promise<unknown>[] | ((transaction: unknown) => unknown)) =>
      Array.isArray(operation) ? Promise.all(operation) : operation(prisma),
    ),
  };

  return {
    service: new TermsService(prisma as unknown as PrismaService),
    prisma,
  };
}

function termRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: termId,
    name: "Fall 2026",
    startsAt: new Date("2026-08-15T00:00:00.000Z"),
    endsAt: new Date("2026-12-20T00:00:00.000Z"),
    archivedAt: null,
    createdAt: new Date("2026-08-01T00:00:00.000Z"),
    updatedAt: new Date("2026-08-01T00:00:00.000Z"),
    _count: {
      courses: 0,
    },
    ...overrides,
  };
}

describe("TermsService", () => {
  it("creates a term and records an audit event", async () => {
    const { service, prisma } = createService();
    vi.mocked(prisma.term.create).mockResolvedValue(termRecord() as never);

    const result = await service.create(admin, {
      name: "Fall 2026",
      startsAt: "2026-08-15T00:00:00.000Z",
      endsAt: "2026-12-20T00:00:00.000Z",
    });

    expect(prisma.term.create).toHaveBeenCalledWith({
      data: {
        name: "Fall 2026",
        startsAt: new Date("2026-08-15T00:00:00.000Z"),
        endsAt: new Date("2026-12-20T00:00:00.000Z"),
      },
      include: { _count: { select: { courses: true } } },
    });
    expect(result).toMatchObject({
      id: termId,
      name: "Fall 2026",
      courseCount: 0,
    });
    expect(prisma.auditEvent.create).toHaveBeenCalled();
  });

  it("rejects a case-insensitive duplicate name", async () => {
    const { service, prisma } = createService();
    vi.mocked(prisma.term.findFirst).mockResolvedValue({ id: termId } as never);

    await expect(
      service.create(admin, {
        name: "fall 2026",
        startsAt: "2026-08-15T00:00:00.000Z",
        endsAt: "2026-12-20T00:00:00.000Z",
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.term.create).not.toHaveBeenCalled();
  });

  it("archives a term and its courses", async () => {
    const { service, prisma } = createService();
    vi.mocked(prisma.term.findUnique).mockResolvedValue(termRecord() as never);
    vi.mocked(prisma.term.update).mockResolvedValue(
      termRecord({ archivedAt: new Date("2026-12-04T00:00:00.000Z") }) as never,
    );
    vi.mocked(prisma.course.updateMany).mockResolvedValue({ count: 2 } as never);

    const result = await service.setArchived(admin, termId, true);

    expect(prisma.course.updateMany).toHaveBeenCalledWith({
      where: { termId },
      data: { archivedAt: expect.any(Date) },
    });
    expect(result.archivedAt).toBeTruthy();
  });
});






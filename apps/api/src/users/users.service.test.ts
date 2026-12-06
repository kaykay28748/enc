import type { AuthUser } from "@enc/contracts";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import { UsersService } from "./users.service.js";

const adminId = "11111111-1111-4111-8111-111111111111";

const actor: AuthUser = {
  id: adminId,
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
    user: {
      findUnique: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
    },
    auditEvent: {
      create: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn(
      async (
        operation: (transaction: unknown) => Promise<unknown>,
        _options?: { isolationLevel: string },
      ) => operation(prisma),
    ),
  };

  return {
    service: new UsersService(prisma as unknown as PrismaService),
    prisma,
  };
}

describe("UsersService", () => {
  it("prevents removing the last active administrator in a serializable transaction", async () => {
    const { service, prisma } = createService();
    prisma.user.findUnique.mockResolvedValue({
      id: adminId,
      email: actor.email,
      displayName: actor.displayName,
      systemRole: "ADMIN",
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ssoSubject: null,
    });
    prisma.user.count.mockResolvedValue(1);

    await expect(service.updateRole(actor, adminId, "STUDENT")).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "Serializable",
    });
  });

  it("returns a retryable conflict when concurrent administrator changes collide", async () => {
    const { service, prisma } = createService();
    prisma.$transaction.mockRejectedValue({ code: "P2034" });

    await expect(service.updateRole(actor, adminId, "STUDENT")).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it("fails the user change when its audit write fails", async () => {
    const { service, prisma } = createService();
    prisma.user.findUnique.mockResolvedValue({
      id: "22222222-2222-4222-8222-222222222222",
      email: "student@example.edu",
      displayName: "Student",
      systemRole: "STUDENT",
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ssoSubject: null,
    });
    prisma.user.update.mockResolvedValue({
      id: "22222222-2222-4222-8222-222222222222",
      email: "student@example.edu",
      displayName: "Student",
      systemRole: "INSTRUCTOR",
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    prisma.auditEvent.create.mockRejectedValue(new Error("audit store unavailable"));

    await expect(
      service.updateRole(actor, "22222222-2222-4222-8222-222222222222", "INSTRUCTOR"),
    ).rejects.toThrow("audit store unavailable");
  });
});






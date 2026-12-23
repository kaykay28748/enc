import { type AuthUser, auditLogQuerySchema } from "@enc/contracts";
import { BadRequestException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { describe, expect, it, vi } from "vitest";
import type { PinIssuanceService } from "../auth/pin-issuance.service.js";
import type { SessionService } from "../auth/session.service.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import type { RedisService } from "../redis/redis.service.js";
import { AdminService } from "./admin.service.js";

const actorId = "11111111-1111-4111-8111-111111111111";
const targetId = "22222222-2222-4222-8222-222222222222";

const actor: AuthUser = {
  id: actorId,
  email: "admin@example.edu",
  displayName: "System Admin",
  systemRole: "SYSTEM_ADMIN",
  roles: ["SYSTEM_ADMIN"],
  permissions: [
    "user:read",
    "user:create",
    "user:update",
    "user:role_assign",
    "user:status_change",
    "auth:reset_credentials",
    "audit:read",
    "system:health_read",
    "system:backup_trigger",
  ],
  isActive: true,
  status: "ACTIVE",
  lastLoginAt: null,
};

function createService(target: Record<string, unknown> = {}) {
  const prisma = {
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: targetId,
        email: "student@example.edu",
        displayName: "Candidate",
        systemRole: "STUDENT",
        isActive: true,
        accountStatus: "ACTIVE",
        userRoles: [{ role: "STUDENT" }],
        ...target,
      }),
      update: vi.fn(),
      count: vi.fn(),
    },
    auditEvent: { create: vi.fn() },
    $transaction: vi.fn(async (operation: (tx: unknown) => Promise<unknown>) => operation(prisma)),
  };
  const service = new AdminService(
    prisma as unknown as PrismaService,
    {} as RedisService,
    {} as SessionService,
    { get: vi.fn() } as unknown as ConfigService,
    {} as PinIssuanceService,
  );
  return { service, prisma };
}

describe("AdminService role security", () => {
  it("rejects all self-role changes", async () => {
    const { service, prisma } = createService();
    await expect(
      service.replaceRoles(
        actor,
        actorId,
        { roles: ["STUDENT"] },
        {
          headers: {},
          url: "/admin/users",
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("requires a reason before assigning the System Admin role", async () => {
    const { service, prisma } = createService();
    await expect(
      service.replaceRoles(
        actor,
        targetId,
        { roles: ["SYSTEM_ADMIN"] },
        {
          headers: {},
          url: "/admin/users",
        },
      ),
    ).rejects.toThrow("A reason is required when assigning a System Admin role.");
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.auditEvent.create).not.toHaveBeenCalled();
  });
});

describe("Audit log query parsing", () => {
  it("normalizes a single action query parameter to an array", () => {
    expect(auditLogQuerySchema.parse({ action: "user.created" }).action).toEqual(["user.created"]);
  });

  it("preserves multiple selected action query parameters", () => {
    expect(
      auditLogQuerySchema.parse({ action: ["user.created", "auth.login_failed"] }).action,
    ).toEqual(["user.created", "auth.login_failed"]);
  });
});

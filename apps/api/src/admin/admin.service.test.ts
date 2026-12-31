import { type AuthUser, auditLogQuerySchema, type ServiceHealth } from "@enc/contracts";
import { BadRequestException, ConflictException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { describe, expect, it, vi } from "vitest";
import type { PinIssuanceService } from "../auth/pin-issuance.service.js";
import type { SessionService } from "../auth/session.service.js";
import type { StorageService } from "../files/storage.service.js";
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

function createService(
  target: Record<string, unknown> = {},
  overrides: {
    sessions?: Partial<SessionService>;
    pinIssuance?: Partial<PinIssuanceService>;
    config?: Record<string, unknown>;
    storage?: Partial<StorageService>;
    redis?: Partial<RedisService>;
  } = {},
) {
  const prisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ uptimeSeconds: 1234 }]),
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
  const sessions = {
    destroyAll: vi.fn().mockResolvedValue(undefined),
    ...overrides.sessions,
  } as unknown as SessionService;
  const pinIssuance = {
    preparePin: vi.fn().mockResolvedValue({
      pin: "48291",
      salt: "test-salt",
      hash: "scrypt$32768$8$1$test-salt$test-hash",
    }),
    recordIssuance: vi.fn().mockResolvedValue({ issuanceId: "issuance-id" }),
    ...overrides.pinIssuance,
  } as unknown as PinIssuanceService;
  const redis = {
    status: "ready",
    ping: vi.fn().mockResolvedValue("PONG"),
    info: vi.fn().mockResolvedValue("uptime_in_seconds:4321\r\n"),
    ...overrides.redis,
  } as unknown as RedisService;
  const storage = {
    checkHealth: vi.fn().mockResolvedValue(undefined),
    ...overrides.storage,
  } as unknown as StorageService;
  const service = new AdminService(
    prisma as unknown as PrismaService,
    redis,
    sessions,
    { get: vi.fn((key: string) => overrides.config?.[key]) } as unknown as ConfigService,
    pinIssuance,
    storage,
  );
  return { service, prisma, sessions, pinIssuance, storage };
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

describe("AdminService PIN reissue", () => {
  const request = { headers: {}, url: "/admin/users/reissue-pin" };
  const input = {
    reason: "Lost PIN",
    identityVerified: true as const,
    verificationReference: "ID-12345",
  };

  it("reissues a student PIN, revokes sessions, and audits without the PIN", async () => {
    const { service, prisma, sessions } = createService(
      { pinReissueCount: 0, pinLastReissuedAt: null },
      { config: { PIN_REISSUE_MAX_PER_DAY: 2 } },
    );
    vi.mocked(prisma.user.update).mockResolvedValue({
      id: targetId,
      email: "student@example.edu",
      displayName: "Candidate",
      systemRole: "STUDENT",
      isActive: true,
      accountStatus: "ACTIVE",
      userRoles: [{ role: "STUDENT" }],
      pinReissueCount: 1,
      lastLoginAt: null,
    } as never);

    const result = await service.reissuePin(actor, targetId, input, request);

    expect(result.pin).toMatch(/^\d{5}$/);
    expect(result.issuanceId).toBe("issuance-id");
    expect(sessions.destroyAll).toHaveBeenCalledWith(targetId);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: targetId },
      data: expect.objectContaining({
        pinHash: "scrypt$32768$8$1$test-salt$test-hash",
        pinSalt: "test-salt",
        pinDeliveryStatus: "REVEALED_ONCE",
        pinReissueCount: 1,
        failedLoginAttempts: 0,
        lockedUntil: null,
      }),
      include: { userRoles: { select: { role: true } } },
    });
    expect(prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "auth.pin_reissued" }),
    });
    expect(JSON.stringify(prisma.auditEvent.create.mock.calls)).not.toContain(result.pin);
  });

  it("enforces the daily reissue cooldown", async () => {
    const { service, sessions } = createService(
      {
        pinReissueCount: 2,
        pinLastReissuedAt: new Date(Date.now() - 60 * 60 * 1000),
      },
      { config: { PIN_REISSUE_MAX_PER_DAY: 2 } },
    );

    await expect(service.reissuePin(actor, targetId, input, request)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(sessions.destroyAll).not.toHaveBeenCalled();
  });

  it("rejects reissue for non-student accounts", async () => {
    const { service, sessions } = createService({
      systemRole: "INSTRUCTOR",
      userRoles: [{ role: "INSTRUCTOR" }],
    });

    await expect(service.reissuePin(actor, targetId, input, request)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(sessions.destroyAll).not.toHaveBeenCalled();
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

describe("AdminService service health", () => {
  function getServices(service: AdminService): Promise<ServiceHealth[]> {
    return (service as unknown as { getServices: () => Promise<ServiceHealth[]> }).getServices();
  }

  it("reports File Storage ONLINE with measured latency when S3 health check succeeds", async () => {
    const { service, storage } = createService();

    const services = await getServices(service);
    const storageHealth = services.find((item) => item.name === "File Storage");

    expect(services.map((item) => item.name)).toEqual([
      "PostgreSQL",
      "Redis",
      "File Storage",
      "Offline Sync Queue",
    ]);
    expect(storageHealth).toMatchObject({ status: "ONLINE", uptimeSeconds: null, detail: null });
    expect(typeof storageHealth?.latencyMs).toBe("number");
    expect(storageHealth?.latencyMs).toBeGreaterThanOrEqual(0);
    expect(storage.checkHealth).toHaveBeenCalledTimes(1);
  });

  it("reports File Storage OFFLINE with the failure detail when S3 health check fails", async () => {
    const { service } = createService(
      {},
      { storage: { checkHealth: vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED")) } },
    );

    const services = await getServices(service);
    const byName = (name: string) => services.find((item) => item.name === name);

    expect(byName("File Storage")?.status).toBe("OFFLINE");
    expect(byName("File Storage")?.detail).toContain("ECONNREFUSED");
    expect(byName("PostgreSQL")?.status).toBe("ONLINE");
    expect(byName("Redis")?.status).toBe("ONLINE");
  });
});

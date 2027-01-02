import { BadRequestException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import { AuthService } from "./auth.service.js";
import type { OidcService } from "./oidc.service.js";
import { hashPassword, hashPin } from "./password.js";
import type { PinRateLimitService } from "./pin-rate-limit.service.js";
import type { SessionService } from "./session.service.js";

function createService(overrides: Record<string, unknown> = {}) {
  const values: Record<string, unknown> = {
    NODE_ENV: "development",
    DEV_AUTH_ENABLED: true,
    OIDC_AUTO_PROVISION: true,
    ...overrides,
  };
  const configService = {
    get: vi.fn((key: string) => values[key]),
  } as unknown as ConfigService;
  const prisma = {
    user: {
      upsert: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    auditEvent: {
      create: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn(),
  } as unknown as PrismaService;
  const sessions = {
    create: vi.fn().mockResolvedValue({
      token: "test-token",
      expiresAt: new Date("2026-01-01T00:00:00.000Z"),
    }),
    destroy: vi.fn(),
    destroyAll: vi.fn().mockResolvedValue(undefined),
  } as unknown as SessionService;
  const oidc = {
    isEnabled: vi.fn().mockReturnValue(false),
  } as unknown as OidcService;
  const rateLimits = {
    assertAllowed: vi.fn().mockResolvedValue(undefined),
    recordAttempt: vi.fn().mockResolvedValue(undefined),
  } as unknown as PinRateLimitService;

  return {
    service: new AuthService(prisma, sessions, oidc, configService, rateLimits),
    prisma,
    sessions,
    rateLimits,
  };
}

describe("AuthService", () => {
  it("disables development sign-in in production", () => {
    const { service } = createService({
      NODE_ENV: "production",
      DEV_AUTH_ENABLED: true,
    });

    expect(service.getConfig()).toEqual({
      devAuthEnabled: false,
      ssoEnabled: false,
      passwordAuthEnabled: true,
      pinAuthEnabled: true,
    });
  });

  it("rejects development sign-in when disabled", async () => {
    const { service } = createService({ DEV_AUTH_ENABLED: false });

    await expect(
      service.devLogin({
        email: "student@example.edu",
        displayName: "Student",
        role: "STUDENT",
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("upserts the development user and creates a session", async () => {
    const { service, prisma, sessions } = createService();
    const lastLoginAt = new Date("2026-12-03T12:00:00.000Z");
    const user = {
      id: "2df7d76d-4c12-47d9-a36f-c4f006b4fe24",
      email: "teacher@example.edu",
      displayName: "Test Teacher",
      systemRole: "INSTRUCTOR",
      isActive: true,
      lastLoginAt,
    };
    vi.mocked(prisma.user.upsert).mockResolvedValue(user as never);

    const result = await service.devLogin({
      email: "teacher@example.edu",
      displayName: "Test Teacher",
      role: "INSTRUCTOR",
    });

    expect(prisma.user.upsert).toHaveBeenCalledWith({
      where: { email: "teacher@example.edu" },
      create: expect.objectContaining({
        email: "teacher@example.edu",
        displayName: "Test Teacher",
        systemRole: "INSTRUCTOR",
      }),
      update: expect.objectContaining({
        displayName: "Test Teacher",
        systemRole: "INSTRUCTOR",
        isActive: true,
      }),
      include: { userRoles: { select: { role: true } } },
    });
    expect(sessions.create).toHaveBeenCalledWith(user.id);
    expect(result.user).toMatchObject({
      id: user.id,
      systemRole: "INSTRUCTOR",
      lastLoginAt: lastLoginAt.toISOString(),
    });
  });

  describe("PIN sign-in", () => {
    async function studentWithPin(overrides: Record<string, unknown> = {}) {
      const { salt, hash } = await hashPin("48291", "test-pepper");
      return {
        id: "8df7d76d-4c12-47d9-a36f-c4f006b4fe24",
        email: "student@example.edu",
        displayName: "Student One",
        serviceNumber: "N12345",
        systemRole: "STUDENT",
        isActive: true,
        accountStatus: "ACTIVE",
        pinHash: hash,
        pinSalt: salt,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        userRoles: [{ role: "STUDENT" }],
        ...overrides,
      };
    }

    it("authenticates a student with service number and PIN", async () => {
      const { service, prisma, sessions, rateLimits } = createService({
        PIN_PEPPER: "test-pepper",
      });
      const user = await studentWithPin();
      vi.mocked(prisma.user.findUnique).mockResolvedValue(user as never);
      vi.mocked(prisma.user.update).mockResolvedValue({
        ...user,
        failedLoginAttempts: 0,
        lockedUntil: null,
      } as never);

      const result = await service.pinLogin({ serviceNumber: "n12345", pin: "48291" }, "127.0.0.1");

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { serviceNumber: "n12345" },
        include: { userRoles: { select: { role: true } } },
      });
      expect(sessions.create).toHaveBeenCalledWith(user.id);
      expect(rateLimits.recordAttempt).not.toHaveBeenCalled();
      expect(prisma.auditEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: "auth.login",
          metadata: { method: "pin" },
        }),
      });
      expect(result.user.serviceNumber).toBe("N12345");
    });

    it("increments failures, sets progressive lockout, and records a generic failure", async () => {
      const { service, prisma, rateLimits } = createService({ PIN_PEPPER: "test-pepper" });
      const user = await studentWithPin({ failedLoginAttempts: 4 });
      vi.mocked(prisma.user.findUnique).mockResolvedValue(user as never);
      vi.mocked(prisma.user.update)
        .mockResolvedValueOnce({ failedLoginAttempts: 5 } as never)
        .mockResolvedValueOnce({} as never);

      await expect(
        service.pinLogin({ serviceNumber: "N12345", pin: "00000" }, "127.0.0.1"),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: user.id },
        data: { failedLoginAttempts: { increment: 1 } },
        select: { failedLoginAttempts: true },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: user.id },
        data: { lockedUntil: expect.any(Date) },
      });
      expect(rateLimits.recordAttempt).toHaveBeenCalled();
      expect(prisma.auditEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: "auth.login_failed",
          metadata: { method: "pin" },
        }),
      });
    });

    it("rejects unknown service numbers with generic error and still records an attempt", async () => {
      const { service, prisma, rateLimits, sessions } = createService();
      vi.mocked(prisma.user.findUnique).mockResolvedValue(null);

      await expect(
        service.pinLogin({ serviceNumber: "N99999", pin: "48291" }, "127.0.0.1"),
      ).rejects.toThrow("Service number or PIN is incorrect.");

      expect(rateLimits.recordAttempt).toHaveBeenCalled();
      expect(sessions.create).not.toHaveBeenCalled();
    });

    it("never allows non-student accounts to sign in with a PIN", async () => {
      const { service, prisma, sessions } = createService();
      const user = await studentWithPin({
        systemRole: "SYSTEM_ADMIN",
        userRoles: [{ role: "SYSTEM_ADMIN" }],
      });
      vi.mocked(prisma.user.findUnique).mockResolvedValue(user as never);

      await expect(
        service.pinLogin({ serviceNumber: "N12345", pin: "48291" }, "127.0.0.1"),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(sessions.create).not.toHaveBeenCalled();
    });

    it("blocks attempts when the rate limit is exceeded", async () => {
      const { service, rateLimits } = createService();
      vi.mocked(rateLimits.assertAllowed).mockRejectedValue(new Error("rate limited"));

      await expect(
        service.pinLogin({ serviceNumber: "N12345", pin: "48291" }, "127.0.0.1"),
      ).rejects.toThrow("rate limited");
    });
  });

  describe("Password change", () => {
    const currentPassword = "TemporaryPassword9!";
    const newPassword = "PersonalPassword9!";

    async function userWithPassword(overrides: Record<string, unknown> = {}) {
      const credentials = await hashPassword(currentPassword);
      return {
        id: "5df7d76d-4c12-47d9-a36f-c4f006b4fe24",
        email: "officer@example.edu",
        displayName: "Test Officer",
        systemRole: "ADMIN",
        isActive: true,
        accountStatus: "ACTIVE",
        passwordHash: credentials.hash,
        passwordSalt: credentials.salt,
        mustChangePassword: true,
        failedLoginAttempts: 2,
        lockedUntil: new Date("2026-01-01T00:00:00.000Z"),
        userRoles: [{ role: "ADMIN" }],
        ...overrides,
      };
    }

    it("updates the password, clears the forced-change flag, and rotates sessions", async () => {
      const { service, prisma, sessions } = createService();
      const user = await userWithPassword();
      const updated = {
        ...user,
        mustChangePassword: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
      };
      vi.mocked(prisma.user.findUnique).mockResolvedValue(user as never);
      vi.mocked(prisma.$transaction).mockImplementation((async (
        callback: (tx: unknown) => unknown,
      ) =>
        callback({
          user: { update: vi.fn().mockResolvedValue(updated) },
          auditEvent: { create: vi.fn().mockResolvedValue({}) },
        })) as never);

      const result = await service.changePassword(user.id, { currentPassword, newPassword });

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(sessions.destroyAll).toHaveBeenCalledWith(user.id);
      expect(sessions.create).toHaveBeenCalledWith(user.id);
      expect(result.user.mustChangePassword).toBe(false);
    });

    it("rejects an incorrect current password", async () => {
      const { service, prisma, sessions } = createService();
      vi.mocked(prisma.user.findUnique).mockResolvedValue((await userWithPassword()) as never);

      await expect(
        service.changePassword("5df7d76d-4c12-47d9-a36f-c4f006b4fe24", {
          currentPassword: "WrongPassword9!",
          newPassword,
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(sessions.create).not.toHaveBeenCalled();
    });

    it("rejects accounts without a configured password", async () => {
      const { service, prisma } = createService();
      vi.mocked(prisma.user.findUnique).mockResolvedValue(
        (await userWithPassword({ passwordHash: null, passwordSalt: null })) as never,
      );

      await expect(
        service.changePassword("5df7d76d-4c12-47d9-a36f-c4f006b4fe24", {
          currentPassword,
          newPassword,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});

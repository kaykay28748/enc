import { ForbiddenException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import { AuthService } from "./auth.service.js";
import type { OidcService } from "./oidc.service.js";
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
  } as unknown as PrismaService;
  const sessions = {
    create: vi.fn().mockResolvedValue({
      token: "test-token",
      expiresAt: new Date("2026-01-01T00:00:00.000Z"),
    }),
    destroy: vi.fn(),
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
});

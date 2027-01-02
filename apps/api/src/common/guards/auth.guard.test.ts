import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import type { Reflector } from "@nestjs/core";
import { describe, expect, it, vi } from "vitest";
import type { SessionService } from "../../auth/session.service.js";
import type { PrismaService } from "../../prisma/prisma.service.js";
import type { AuthRequest } from "../types/auth-request.js";
import { AuthGuard } from "./auth.guard.js";

function createGuard(overrides: { url?: string; mustChangePassword?: boolean } = {}) {
  const token = "session-token";
  const cookieHeader = `enc_session=${token}`;
  const request: AuthRequest = {
    url: overrides.url ?? "/api/v1/auth/me",
    headers: { cookie: cookieHeader },
  };
  const reflector = {
    getAllAndOverride: vi.fn().mockReturnValue(false),
  } as unknown as Reflector;
  const sessions = {
    get: vi.fn().mockResolvedValue({
      userId: "user-id",
      createdAt: "2026-01-01T00:00:00.000Z",
      expiresAt: "2099-01-01T00:00:00.000Z",
    }),
    destroy: vi.fn(),
  } as unknown as SessionService;
  const prisma = {
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: "user-id",
        email: "officer@example.edu",
        displayName: "Test Officer",
        systemRole: "ADMIN",
        isActive: true,
        accountStatus: "ACTIVE",
        mustChangePassword: overrides.mustChangePassword ?? true,
        userRoles: [{ role: "ADMIN" }],
      }),
    },
  } as unknown as PrismaService;
  const configService = {
    get: vi.fn((key: string) => (key === "SESSION_COOKIE_NAME" ? "enc_session" : undefined)),
  } as unknown as ConfigService;
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => ({}),
    getClass: () => ({}),
  };

  return {
    guard: new AuthGuard(reflector, sessions, prisma, configService),
    context: context as never,
    request,
    sessions,
    prisma,
  };
}

describe("AuthGuard", () => {
  it("allows /auth/me while a password change is required", async () => {
    const { guard, context, request } = createGuard({ url: "/api/v1/auth/me" });

    expect(await guard.canActivate(context)).toBe(true);
    expect(request.user?.mustChangePassword).toBe(true);
  });

  it("allows /auth/change-password while a password change is required", async () => {
    const { guard, context } = createGuard({ url: "/api/v1/auth/change-password" });

    expect(await guard.canActivate(context)).toBe(true);
  });

  it("blocks other routes while a password change is required", async () => {
    const { guard, context } = createGuard({ url: "/api/v1/admin/users?page=1" });

    await expect(guard.canActivate(context)).rejects.toThrow(
      "Change your temporary password before continuing.",
    );
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("does not block routes after the password has been changed", async () => {
    const { guard, context } = createGuard({
      url: "/api/v1/admin/users",
      mustChangePassword: false,
    });

    expect(await guard.canActivate(context)).toBe(true);
  });

  it("rejects inactive users", async () => {
    const { guard, context, sessions } = createGuard();
    vi.mocked(sessions.get).mockResolvedValue(null);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

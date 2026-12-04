import { ForbiddenException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { describe, expect, it, vi } from "vitest";
import { CsrfGuard } from "./csrf.guard.js";

function createGuard() {
  const config = {
    WEB_ORIGIN: "https://lms.example.edu",
    CORS_ORIGIN: "https://lms.example.edu, https://admin.example.edu",
  };
  const configService = {
    get: vi.fn((key: string) => config[key as keyof typeof config]),
  } as unknown as ConfigService;
  const guard = new CsrfGuard(configService);
  const context = (request: { method: string; headers: { origin?: string } }) =>
    ({
      switchToHttp: () => ({ getRequest: () => request }),
    }) as never;

  return { guard, context };
}

describe("CsrfGuard", () => {
  it("allows safe methods without an origin", () => {
    const { guard, context } = createGuard();

    expect(guard.canActivate(context({ method: "GET", headers: {} }))).toBe(true);
  });

  it("allows unsafe requests from configured web origins", () => {
    const { guard, context } = createGuard();

    expect(
      guard.canActivate(
        context({ method: "POST", headers: { origin: "https://admin.example.edu" } }),
      ),
    ).toBe(true);
  });

  it("rejects unsafe requests without a trusted origin", () => {
    const { guard, context } = createGuard();

    expect(() => guard.canActivate(context({ method: "PATCH", headers: {} }))).toThrow(
      ForbiddenException,
    );
    expect(() =>
      guard.canActivate(
        context({ method: "DELETE", headers: { origin: "https://evil.example.edu" } }),
      ),
    ).toThrow(ForbiddenException);
  });
});

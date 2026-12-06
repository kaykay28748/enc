import { describe, expect, it, vi } from "vitest";
import type { ConfigService } from "@nestjs/config";
import type { RedisService } from "../redis/redis.service.js";
import { SessionService } from "./session.service.js";

describe("SessionService", () => {
  it("revokes indexed and pre-index sessions for an account", async () => {
    const redis = {
      smembers: vi.fn().mockResolvedValue(["indexed-token"]),
      scan: vi.fn().mockResolvedValue([
        "0",
        ["session:legacy-token", "session:other-user-token"],
      ]),
      mget: vi.fn().mockResolvedValue([
        JSON.stringify({ userId: "user-1", expiresAt: "2099-01-01T00:00:00.000Z" }),
        JSON.stringify({ userId: "user-2", expiresAt: "2099-01-01T00:00:00.000Z" }),
      ]),
      del: vi.fn().mockResolvedValue(1),
    };
    const config = { get: vi.fn() };
    const service = new SessionService(
      redis as unknown as RedisService,
      config as unknown as ConfigService,
    );

    await service.destroyAll("user-1");

    expect(redis.del).toHaveBeenCalledWith(
      "session:indexed-token",
      "session:legacy-token",
    );
    expect(redis.del).toHaveBeenCalledWith("user-sessions:user-1");
  });
});

import { randomBytes } from "node:crypto";
import { HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";
import { RedisService } from "../redis/redis.service.js";

export interface PinRateLimitRule {
  scope: string;
  key: string;
  maxAttempts: number;
  windowSeconds: number;
}

@Injectable()
export class PinRateLimitService {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  async assertAllowed(
    rules: PinRateLimitRule[],
    now = Date.now(),
  ): Promise<void> {
    for (const rule of rules) {
      const key = `pin-auth:attempts:${rule.scope}:${rule.key}`;
      const windowStart = now - rule.windowSeconds * 1000;
      await this.redis.zremrangebyscore(key, "-inf", windowStart);
      const attempts = await this.redis.zcard(key);
      if (attempts >= rule.maxAttempts) {
        throw new HttpException(
          "Too many PIN sign-in attempts. Try again later.",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
  }

  async recordAttempt(rules: PinRateLimitRule[], now = Date.now()): Promise<void> {
    const member = `${now}-${randomBytes(6).toString("hex")}`;
    await Promise.all(
      rules.map(async (rule) => {
        const key = `pin-auth:attempts:${rule.scope}:${rule.key}`;
        const windowStart = now - rule.windowSeconds * 1000;
        await this.redis.zremrangebyscore(key, "-inf", windowStart);
        await this.redis.zadd(key, now, member);
        await this.redis.pexpire(key, rule.windowSeconds * 1000);
      }),
    );
  }
}

import { randomBytes } from "node:crypto";
import { Inject, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { RedisService } from "../redis/redis.service.js";

interface SessionData {
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface CreatedSession {
  token: string;
  expiresAt: Date;
}

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);
  private readonly keyPrefix = "session:";

  constructor(
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ConfigService) private readonly configService: ConfigService,
  ) {}

  private get ttlSeconds(): number {
    return this.configService.get<number>("SESSION_TTL_SECONDS") ?? 60 * 60 * 24 * 7;
  }

  async create(userId: string): Promise<CreatedSession> {
    const token = randomBytes(32).toString("base64url");
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + this.ttlSeconds * 1000);
    const data: SessionData = {
      userId,
      createdAt: createdAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };

    try {
      await this.redis.set(
        `${this.keyPrefix}${token}`,
        JSON.stringify(data),
        "EX",
        this.ttlSeconds,
      );
      await this.redis.sadd(`user-sessions:${userId}`, token);
      await this.redis.expire(`user-sessions:${userId}`, this.ttlSeconds);
    } catch (error) {
      this.logger.error(`Could not create session: ${(error as Error).message}`);
      throw new ServiceUnavailableException("Session store is unavailable.");
    }

    return { token, expiresAt };
  }

  async get(token: string): Promise<SessionData | null> {
    let raw: string | null;

    try {
      raw = await this.redis.get(`${this.keyPrefix}${token}`);
    } catch (error) {
      this.logger.error(`Could not read session: ${(error as Error).message}`);
      throw new ServiceUnavailableException("Session store is unavailable.");
    }

    if (!raw) {
      return null;
    }

    try {
      const data = JSON.parse(raw) as SessionData;

      if (!data.userId || !data.expiresAt || Date.parse(data.expiresAt) <= Date.now()) {
        await this.destroy(token);
        return null;
      }

      return data;
    } catch {
      await this.destroy(token);
      return null;
    }
  }

  async destroy(token: string): Promise<void> {
    try {
      await this.redis.del(`${this.keyPrefix}${token}`);
    } catch (error) {
      this.logger.warn(`Could not delete session: ${(error as Error).message}`);
    }
  }

  async destroyAll(userId: string): Promise<void> {
    try {
      const indexKey = `user-sessions:${userId}`;
      const tokens = new Set(await this.redis.smembers(indexKey));
      let cursor = "0";
      do {
        const [nextCursor, keys] = await this.redis.scan(
          cursor,
          "MATCH",
          `${this.keyPrefix}*`,
          "COUNT",
          100,
        );
        cursor = nextCursor;
        if (keys.length) {
          const records = await this.redis.mget(...keys);
          records.forEach((value, index) => {
            if (!value) return;
            try {
              const session = JSON.parse(value) as SessionData;
              if (session.userId === userId) {
                tokens.add(keys[index].slice(this.keyPrefix.length));
              }
            } catch {
              // Ignore malformed, unrelated session values.
            }
          });
        }
      } while (cursor !== "0");
      if (tokens.size > 0) {
        await this.redis.del(...[...tokens].map((token) => `${this.keyPrefix}${token}`));
      }
      await this.redis.del(indexKey);
    } catch (error) {
      this.logger.error(`Could not revoke user sessions: ${(error as Error).message}`);
      throw new ServiceUnavailableException("Could not revoke active sessions.");
    }
  }
}

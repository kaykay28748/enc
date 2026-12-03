import { Inject, Injectable, Logger, type OnApplicationShutdown } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Redis } from "ioredis";

@Injectable()
export class RedisService extends Redis implements OnApplicationShutdown {
  private readonly logger = new Logger(RedisService.name);

  constructor(@Inject(ConfigService) configService: ConfigService) {
    super({
      host: configService.get<string>("REDIS_HOST") ?? "localhost",
      port: configService.get<number>("REDIS_PORT") ?? 6379,
      lazyConnect: true,
      maxRetriesPerRequest: 2,
    });

    this.on("error", (error) => {
      this.logger.warn(`Redis connection error: ${error.message}`);
    });
  }

  async onApplicationShutdown() {
    if (this.status === "end" || this.status === "wait") {
      return;
    }

    try {
      await this.quit();
    } catch {
      this.disconnect();
    }
  }
}

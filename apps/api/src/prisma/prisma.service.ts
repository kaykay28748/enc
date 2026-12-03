import { Inject, Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnApplicationShutdown {
  constructor(@Inject(ConfigService) configService: ConfigService) {
    const connectionString =
      configService.get<string>("DATABASE_URL") ??
      "postgresql://enc:enc@localhost:5432/enc?schema=public";

    super({ adapter: new PrismaPg({ connectionString }) });
  }

  async onApplicationShutdown() {
    await this.$disconnect();
  }
}

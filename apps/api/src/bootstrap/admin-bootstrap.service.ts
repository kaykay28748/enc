import { Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service.js";

@Injectable()
export class AdminBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(AdminBootstrapService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly configService: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    const email = this.configService.get<string>("ADMIN_EMAIL");

    if (!email) {
      return;
    }

    const displayName = this.configService.get<string>("ADMIN_NAME") ?? "Administrator";

    try {
      const user = await this.prisma.user.upsert({
        where: { email },
        create: {
          email,
          displayName,
          systemRole: "ADMIN",
          userRoles: { create: [{ role: "ADMIN" }, { role: "SYSTEM_ADMIN" }] },
        },
        update: {
          systemRole: "ADMIN",
          isActive: true,
          userRoles: {
            deleteMany: { role: { in: ["ADMIN", "SYSTEM_ADMIN"] } },
            create: [{ role: "ADMIN" }, { role: "SYSTEM_ADMIN" }],
          },
        },
      });

      this.logger.log(`Administrator account is ready for ${user.email}.`);
    } catch (error) {
      this.logger.error(
        `Could not bootstrap the administrator account: ${(error as Error).message}`,
      );
    }
  }
}

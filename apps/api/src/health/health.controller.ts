import type { ApiHealth } from "@enc/contracts";
import { Controller, Get, Inject } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator.js";

@Public()
@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(@Inject(ConfigService) private readonly configService: ConfigService) {}

  @Get()
  @ApiOkResponse({ description: "The API is running." })
  getHealth(): ApiHealth {
    return {
      status: "ok",
      version: this.configService.get<string>("APP_VERSION") ?? "0.1.0",
      timestamp: new Date().toISOString(),
    };
  }
}

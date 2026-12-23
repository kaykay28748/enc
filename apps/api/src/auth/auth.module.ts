import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthGuard } from "../common/guards/auth.guard.js";
import { CsrfGuard } from "../common/guards/csrf.guard.js";
import { PermissionsGuard } from "../common/guards/permissions.guard.js";
import { RolesGuard } from "../common/guards/roles.guard.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { OidcService } from "./oidc.service.js";
import { PinIssuanceService } from "./pin-issuance.service.js";
import { PinRateLimitService } from "./pin-rate-limit.service.js";
import { SessionService } from "./session.service.js";

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionService,
    OidcService,
    PinRateLimitService,
    PinIssuanceService,
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
  ],
  exports: [SessionService, PinIssuanceService, PinRateLimitService],
})
export class AuthModule {}

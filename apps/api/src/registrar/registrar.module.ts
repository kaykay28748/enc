import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { TermsModule } from "../terms/terms.module.js";
import { RegistrarController } from "./registrar.controller.js";
import { RegistrarService } from "./registrar.service.js";

@Module({
  imports: [TermsModule, AuthModule],
  controllers: [RegistrarController],
  providers: [RegistrarService],
})
export class RegistrarModule {}

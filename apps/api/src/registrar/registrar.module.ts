import { Module } from "@nestjs/common";
import { RegistrarController } from "./registrar.controller.js";
import { RegistrarService } from "./registrar.service.js";

@Module({
  controllers: [RegistrarController],
  providers: [RegistrarService],
})
export class RegistrarModule {}

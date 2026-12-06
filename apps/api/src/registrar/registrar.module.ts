import { Module } from "@nestjs/common";
import { CoursesModule } from "../courses/courses.module.js";
import { TermsModule } from "../terms/terms.module.js";
import { RegistrarController } from "./registrar.controller.js";
import { RegistrarService } from "./registrar.service.js";

@Module({
  imports: [CoursesModule, TermsModule],
  controllers: [RegistrarController],
  providers: [RegistrarService],
})
export class RegistrarModule {}

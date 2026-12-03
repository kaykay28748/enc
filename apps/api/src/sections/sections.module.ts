import { Module } from "@nestjs/common";
import { CoursesModule } from "../courses/courses.module.js";
import { SectionsController } from "./sections.controller.js";
import { SectionsService } from "./sections.service.js";

@Module({
  imports: [CoursesModule],
  controllers: [SectionsController],
  providers: [SectionsService],
})
export class SectionsModule {}

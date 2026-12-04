import { Module } from "@nestjs/common";
import { CoursesModule } from "../courses/courses.module.js";
import { ContentController } from "./content.controller.js";
import { ContentService } from "./content.service.js";

@Module({
  imports: [CoursesModule],
  controllers: [ContentController],
  providers: [ContentService],
})
export class ContentModule {}

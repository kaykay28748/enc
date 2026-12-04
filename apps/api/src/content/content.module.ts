import { Module } from "@nestjs/common";
import { CoursesModule } from "../courses/courses.module.js";
import {
  AssessmentController,
  ContentController,
  QuestionBankController,
} from "./content.controller.js";
import { ContentService } from "./content.service.js";

@Module({
  imports: [CoursesModule],
  controllers: [ContentController, AssessmentController, QuestionBankController],
  providers: [ContentService],
})
export class ContentModule {}

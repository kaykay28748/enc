import { Module } from "@nestjs/common";
import { CoursesModule } from "../courses/courses.module.js";
import {
  CourseEnrollmentsController,
  EnrollmentSummaryController,
} from "./enrollments.controller.js";
import { EnrollmentsService } from "./enrollments.service.js";

@Module({
  imports: [CoursesModule],
  controllers: [CourseEnrollmentsController, EnrollmentSummaryController],
  providers: [EnrollmentsService],
})
export class EnrollmentsModule {}

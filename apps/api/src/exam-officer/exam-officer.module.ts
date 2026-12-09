import { Module } from "@nestjs/common";
import { ExamOfficerController } from "./exam-officer.controller.js";
import { ExamOfficerService } from "./exam-officer.service.js";

@Module({
  controllers: [ExamOfficerController],
  providers: [ExamOfficerService],
})
export class ExamOfficerModule {}

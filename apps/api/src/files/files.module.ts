import { Module } from "@nestjs/common";
import { CoursesModule } from "../courses/courses.module.js";
import { AttachmentsService } from "./attachments.service.js";
import { FilesController } from "./files.controller.js";
import { StorageService } from "./storage.service.js";

@Module({
  imports: [CoursesModule],
  controllers: [FilesController],
  providers: [StorageService, AttachmentsService],
  exports: [StorageService, AttachmentsService],
})
export class FilesModule {}

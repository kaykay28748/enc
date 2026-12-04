import {
  type AuthUser,
  type CreateLessonInput,
  type CreateModuleInput,
  createLessonSchema,
  createModuleSchema,
  type Lesson,
  type Module,
  type ModuleList,
  type ReorderLessonsInput,
  type ReorderModulesInput,
  reorderLessonsSchema,
  reorderModulesSchema,
  type UpdateLessonInput,
  type UpdateModuleInput,
  updateLessonSchema,
  updateModuleSchema,
} from "@enc/contracts";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../common/decorators/current-user.decorator.js";
import { Roles } from "../common/decorators/roles.decorator.js";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe.js";
import { ContentService } from "./content.service.js";

@ApiTags("content")
@Controller("courses/:courseId/modules")
export class ContentController {
  constructor(@Inject(ContentService) private readonly contentService: ContentService) {}

  @Get()
  @ApiOkResponse({ description: "Lists course modules and visible lessons." })
  list(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ): Promise<ModuleList> {
    return this.contentService.listModules(actor, courseId);
  }

  @Post()
  @Roles("ADMIN", "INSTRUCTOR")
  @ApiCreatedResponse({ description: "Creates a module in a course." })
  createModule(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(createModuleSchema)) input: CreateModuleInput,
  ): Promise<Module> {
    return this.contentService.createModule(actor, courseId, input);
  }

  @Put("reorder")
  @Roles("ADMIN", "INSTRUCTOR")
  @ApiOkResponse({ description: "Reorders modules in a course." })
  reorderModules(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(reorderModulesSchema)) input: ReorderModulesInput,
  ): Promise<ModuleList> {
    return this.contentService.reorderModules(actor, courseId, input);
  }

  @Patch(":moduleId")
  @Roles("ADMIN", "INSTRUCTOR")
  @ApiOkResponse({ description: "Updates a module." })
  updateModule(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("moduleId", new ParseUUIDPipe()) moduleId: string,
    @Body(new ZodValidationPipe(updateModuleSchema)) input: UpdateModuleInput,
  ): Promise<Module> {
    return this.contentService.updateModule(actor, courseId, moduleId, input);
  }

  @Delete(":moduleId")
  @Roles("ADMIN", "INSTRUCTOR")
  @HttpCode(204)
  @ApiNoContentResponse({ description: "Deletes a module and its lessons." })
  async removeModule(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("moduleId", new ParseUUIDPipe()) moduleId: string,
  ): Promise<void> {
    await this.contentService.removeModule(actor, courseId, moduleId);
  }

  @Post(":moduleId/lessons")
  @Roles("ADMIN", "INSTRUCTOR")
  @ApiCreatedResponse({ description: "Creates a lesson in a module." })
  createLesson(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("moduleId", new ParseUUIDPipe()) moduleId: string,
    @Body(new ZodValidationPipe(createLessonSchema)) input: CreateLessonInput,
  ): Promise<Lesson> {
    return this.contentService.createLesson(actor, courseId, moduleId, input);
  }

  @Put(":moduleId/lessons/reorder")
  @Roles("ADMIN", "INSTRUCTOR")
  @ApiOkResponse({ description: "Reorders lessons in a module." })
  reorderLessons(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("moduleId", new ParseUUIDPipe()) moduleId: string,
    @Body(new ZodValidationPipe(reorderLessonsSchema)) input: ReorderLessonsInput,
  ): Promise<ModuleList> {
    return this.contentService.reorderLessons(actor, courseId, moduleId, input);
  }

  @Patch(":moduleId/lessons/:lessonId")
  @Roles("ADMIN", "INSTRUCTOR")
  @ApiOkResponse({ description: "Updates a lesson." })
  updateLesson(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("moduleId", new ParseUUIDPipe()) moduleId: string,
    @Param("lessonId", new ParseUUIDPipe()) lessonId: string,
    @Body(new ZodValidationPipe(updateLessonSchema)) input: UpdateLessonInput,
  ): Promise<Lesson> {
    return this.contentService.updateLesson(actor, courseId, moduleId, lessonId, input);
  }

  @Delete(":moduleId/lessons/:lessonId")
  @Roles("ADMIN", "INSTRUCTOR")
  @HttpCode(204)
  @ApiNoContentResponse({ description: "Deletes a lesson." })
  async removeLesson(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("moduleId", new ParseUUIDPipe()) moduleId: string,
    @Param("lessonId", new ParseUUIDPipe()) lessonId: string,
  ): Promise<void> {
    await this.contentService.removeLesson(actor, courseId, moduleId, lessonId);
  }
}

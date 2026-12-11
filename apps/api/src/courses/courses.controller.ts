import {
  type AuthUser,
  type Course,
  type CourseList,
  type CourseListQuery,
  type CreateCourseInput,
  courseListQuerySchema,
  createCourseSchema,
  type UpdateCourseDescriptionInput,
  type UpdateCourseInput,
  updateCourseDescriptionSchema,
  updateCourseSchema,
} from "@enc/contracts";
import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../common/decorators/current-user.decorator.js";
import { RequirePermissions } from "../common/decorators/permissions.decorator.js";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe.js";
import { CoursesService } from "./courses.service.js";

@ApiTags("courses")
@Controller("courses")
export class CoursesController {
  constructor(@Inject(CoursesService) private readonly coursesService: CoursesService) {}

  @Get()
  @ApiOkResponse({ description: "Lists courses visible to the current user." })
  list(
    @CurrentUser() actor: AuthUser,
    @Query(new ZodValidationPipe(courseListQuerySchema)) query: CourseListQuery,
  ): Promise<CourseList> {
    return this.coursesService.list(actor, query);
  }

  @Get(":id")
  @ApiOkResponse({ description: "Returns a visible course." })
  get(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<Course> {
    return this.coursesService.get(actor, id);
  }

  @Post()
  @RequirePermissions("course:manage")
  @ApiCreatedResponse({ description: "Creates a course." })
  create(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(createCourseSchema)) input: CreateCourseInput,
  ): Promise<Course> {
    return this.coursesService.create(actor, input);
  }

  @Patch(":id")
  @RequirePermissions("course:manage")
  @ApiOkResponse({ description: "Updates a course." })
  update(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateCourseSchema)) input: UpdateCourseInput,
  ): Promise<Course> {
    return this.coursesService.update(actor, id, input);
  }

  @Patch(":id/description")
  @RequirePermissions("course:read")
  @ApiOkResponse({ description: "Updates the course description for an assigned instructor." })
  updateDescription(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateCourseDescriptionSchema)) input: UpdateCourseDescriptionInput,
  ): Promise<Course> {
    return this.coursesService.updateDescription(actor, id, input);
  }

  @Post(":id/archive")
  @RequirePermissions("course:manage")
  @ApiOkResponse({ description: "Archives a course." })
  archive(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<Course> {
    return this.coursesService.setArchived(actor, id, true);
  }

  @Post(":id/restore")
  @RequirePermissions("course:manage")
  @ApiOkResponse({ description: "Restores an archived course." })
  restore(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<Course> {
    return this.coursesService.setArchived(actor, id, false);
  }
}

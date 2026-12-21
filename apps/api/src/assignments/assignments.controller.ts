import {
  type Assignment,
  type AssignmentList,
  type AuthUser,
  type CreateAssignmentInput,
  type CreateCorrectionRequestInput,
  createAssignmentSchema,
  createCorrectionRequestSchema,
  type Gradebook,
  type GradebookVisibilityInput,
  type GradeSubmissionInput,
  gradebookVisibilityInputSchema,
  gradeSubmissionSchema,
  type OverrideGradeInput,
  overrideGradeSchema,
  type StudentGradebook,
  type SubmissionList,
  type UpdateAssignmentInput,
  type UpsertSubmissionInput,
  updateAssignmentSchema,
  upsertSubmissionSchema,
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
import { RequirePermissions } from "../common/decorators/permissions.decorator.js";
import { Roles } from "../common/decorators/roles.decorator.js";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe.js";
import { AssignmentsService } from "./assignments.service.js";

@ApiTags("assignments")
@Controller("courses/:courseId")
export class AssignmentsController {
  constructor(
    @Inject(AssignmentsService) private readonly assignmentsService: AssignmentsService,
  ) {}

  @Get("assignments")
  @ApiOkResponse({ description: "Lists assignments for a course." })
  list(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ): Promise<AssignmentList> {
    return this.assignmentsService.list(actor, courseId);
  }

  @Post("assignments")
  @RequirePermissions("content:manage")
  @ApiCreatedResponse({ description: "Creates an assignment." })
  create(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(createAssignmentSchema)) input: CreateAssignmentInput,
  ): Promise<Assignment> {
    return this.assignmentsService.create(actor, courseId, input);
  }

  @Patch("assignments/:assignmentId")
  @RequirePermissions("content:manage")
  @ApiOkResponse({ description: "Updates an assignment." })
  update(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Body(new ZodValidationPipe(updateAssignmentSchema)) input: UpdateAssignmentInput,
  ): Promise<Assignment> {
    return this.assignmentsService.update(actor, courseId, assignmentId, input);
  }

  @Delete("assignments/:assignmentId")
  @RequirePermissions("content:manage")
  @HttpCode(204)
  @ApiNoContentResponse({ description: "Deletes an assignment." })
  async remove(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
  ): Promise<void> {
    await this.assignmentsService.remove(actor, courseId, assignmentId);
  }

  @Put("assignments/:assignmentId/submission")
  @Roles("STUDENT")
  @ApiOkResponse({ description: "Creates or updates the current student's submission." })
  submit(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Body(new ZodValidationPipe(upsertSubmissionSchema)) input: UpsertSubmissionInput,
  ): Promise<{ id: string }> {
    return this.assignmentsService.upsertMySubmission(actor, courseId, assignmentId, input);
  }

  @Get("assignments/:assignmentId/submissions")
  @RequirePermissions("grade:read")
  @ApiOkResponse({ description: "Lists submissions for an assignment." })
  submissions(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
  ): Promise<SubmissionList> {
    return this.assignmentsService.listSubmissions(actor, courseId, assignmentId);
  }

  @Put("assignments/:assignmentId/submissions/:studentId/grade")
  @RequirePermissions("grade:manage")
  @HttpCode(204)
  @ApiNoContentResponse({ description: "Grades a student submission." })
  async grade(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Param("studentId", new ParseUUIDPipe()) studentId: string,
    @Body(new ZodValidationPipe(gradeSubmissionSchema)) input: GradeSubmissionInput,
  ): Promise<void> {
    await this.assignmentsService.gradeSubmission(actor, courseId, assignmentId, studentId, input);
  }

  @Get("gradebook")
  @RequirePermissions("grade:read")
  @ApiOkResponse({ description: "Returns the course gradebook." })
  gradebook(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ): Promise<Gradebook> {
    return this.assignmentsService.gradebook(actor, courseId);
  }

  @Put("gradebook/items/:itemId/students/:studentId/override")
  @RequirePermissions("grade:override")
  @HttpCode(204)
  @ApiNoContentResponse({ description: "Overrides a student's grade with a recorded reason." })
  async overrideGrade(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("itemId", new ParseUUIDPipe()) itemId: string,
    @Param("studentId", new ParseUUIDPipe()) studentId: string,
    @Body(new ZodValidationPipe(overrideGradeSchema)) input: OverrideGradeInput,
  ): Promise<void> {
    await this.assignmentsService.overrideGrade(actor, courseId, itemId, studentId, input);
  }

  @Get("gradebook/student")
  @Roles("STUDENT")
  @ApiOkResponse({ description: "Returns released gradebook items for the current student." })
  studentGradebook(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ): Promise<StudentGradebook> {
    return this.assignmentsService.studentGradebook(actor, courseId);
  }

  @Get("results/submission")
  @RequirePermissions("results:read")
  getCourseResultSubmission(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ) {
    return this.assignmentsService.getCourseResultSubmission(actor, courseId);
  }

  @Post("results/submission/submit")
  @RequirePermissions("results:submit")
  submitCourseResults(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ) {
    return this.assignmentsService.submitCourseResults(actor, courseId);
  }

  @Post("results/corrections")
  @RequirePermissions("results:submit")
  requestCorrection(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(createCorrectionRequestSchema)) body: CreateCorrectionRequestInput,
  ) {
    return this.assignmentsService.requestGradeCorrection(actor, courseId, body);
  }

  @Patch("gradebook/items/:itemId/visibility")
  @RequirePermissions("grade:manage")
  @HttpCode(204)
  @ApiNoContentResponse({ description: "Updates whether students can see a gradebook item." })
  async updateGradebookItemVisibility(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("itemId", new ParseUUIDPipe()) itemId: string,
    @Body(new ZodValidationPipe(gradebookVisibilityInputSchema)) input: GradebookVisibilityInput,
  ): Promise<void> {
    await this.assignmentsService.updateGradebookItemVisibility(actor, courseId, itemId, input);
  }
}

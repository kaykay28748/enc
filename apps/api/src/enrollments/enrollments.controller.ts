import {
  type AuthUser,
  type BulkEnrollmentCreateInput,
  type BulkEnrollmentResult,
  bulkEnrollmentCreateSchema,
  type CreateEnrollmentInput,
  createEnrollmentSchema,
  type Enrollment,
  type EnrollmentCandidateList,
  type EnrollmentCandidateQuery,
  type EnrollmentList,
  type EnrollmentListQuery,
  type EnrollmentSummary,
  enrollmentCandidateQuerySchema,
  enrollmentListQuerySchema,
  type UpdateEnrollmentInput,
  updateEnrollmentSchema,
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
import { EnrollmentsService } from "./enrollments.service.js";

@ApiTags("enrollments")
@Controller("courses/:courseId/enrollments")
export class CourseEnrollmentsController {
  constructor(
    @Inject(EnrollmentsService) private readonly enrollmentsService: EnrollmentsService,
  ) {}

  @Get()
  @ApiOkResponse({ description: "Lists the enrollments of a course." })
  list(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Query(new ZodValidationPipe(enrollmentListQuerySchema)) query: EnrollmentListQuery,
  ): Promise<EnrollmentList> {
    return this.enrollmentsService.list(actor, courseId, query);
  }

  @Get("candidates")
  @RequirePermissions("enrollment:manage")
  @ApiOkResponse({ description: "Searches active users who can be enrolled in the course." })
  candidates(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Query(new ZodValidationPipe(enrollmentCandidateQuerySchema))
    query: EnrollmentCandidateQuery,
  ): Promise<EnrollmentCandidateList> {
    return this.enrollmentsService.candidates(actor, courseId, query);
  }

  @Post("bulk")
  @RequirePermissions("enrollment:manage")
  @ApiCreatedResponse({ description: "Enrolls multiple users in a course in one transaction." })
  bulkCreate(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(bulkEnrollmentCreateSchema))
    input: BulkEnrollmentCreateInput,
  ): Promise<BulkEnrollmentResult> {
    return this.enrollmentsService.bulkCreate(actor, courseId, input);
  }

  @Post()
  @RequirePermissions("enrollment:manage")
  @ApiCreatedResponse({ description: "Enrolls a user in a course." })
  create(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(createEnrollmentSchema)) input: CreateEnrollmentInput,
  ): Promise<Enrollment> {
    return this.enrollmentsService.create(actor, courseId, input);
  }

  @Patch(":enrollmentId")
  @RequirePermissions("enrollment:manage")
  @ApiOkResponse({ description: "Updates a course enrollment." })
  update(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("enrollmentId", new ParseUUIDPipe()) enrollmentId: string,
    @Body(new ZodValidationPipe(updateEnrollmentSchema)) input: UpdateEnrollmentInput,
  ): Promise<Enrollment> {
    return this.enrollmentsService.update(actor, courseId, enrollmentId, input);
  }
}

@ApiTags("enrollments")
@Controller("enrollments")
export class EnrollmentSummaryController {
  constructor(
    @Inject(EnrollmentsService) private readonly enrollmentsService: EnrollmentsService,
  ) {}

  @Get("summary")
  @ApiOkResponse({ description: "Counts the active enrollments visible to the current user." })
  summary(@CurrentUser() actor: AuthUser): Promise<EnrollmentSummary> {
    return this.enrollmentsService.summary(actor);
  }
}

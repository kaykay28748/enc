import {
  type AuthUser,
  type CreateIntakeInput,
  type CreateIntakeEnrollmentsInput,
  type CreateExamScheduleInput,
  type EligibleInstructorList,
  type EligibleInstructorQuery,
  type EligibleCandidateList,
  type EligibleCandidateQuery,
  type ExamScheduleList,
  type Intake,
  type IntakeAssignments,
  type IntakeEnrollment,
  type IntakeEnrollmentList,
  type IntakeEnrollmentListQuery,
  type IntakeList,
  type IntakeListQuery,
  type IntakeServiceNumberValidationList,
  type RegistrarSummary,
  type SchedulableExamList,
  type ReplaceModuleInstructorsInput,
  replaceModuleInstructorsSchema,
  type UpdateIntakeInput,
  type UpdateIntakeEnrollmentInput,
  type ValidateIntakeServiceNumbersInput,
  type UpdateExamScheduleInput,
  createIntakeEnrollmentsSchema,
  createIntakeSchema,
  createExamScheduleSchema,
  eligibleCandidateQuerySchema,
  eligibleInstructorQuerySchema,
  intakeEnrollmentListQuerySchema,
  intakeListQuerySchema,
  validateIntakeServiceNumbersSchema,
  updateExamScheduleSchema,
  updateIntakeEnrollmentSchema,
  updateIntakeSchema,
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
  Put,
  Query,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../common/decorators/current-user.decorator.js";
import { RequirePermissions } from "../common/decorators/permissions.decorator.js";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe.js";
import { RegistrarService } from "./registrar.service.js";

@ApiTags("registrar")
@Controller("registrar")
export class RegistrarController {
  constructor(@Inject(RegistrarService) private readonly registrarService: RegistrarService) {}

  @Get("summary")
  @RequirePermissions("intake:read")
  @ApiOkResponse({ description: "Returns registrar dashboard counts and upcoming exams." })
  summary(): Promise<RegistrarSummary> {
    return this.registrarService.summary();
  }

  @Get("instructors")
  @RequirePermissions("instructor:assign")
  @ApiOkResponse({ description: "Searches active instructors and their current module workload." })
  eligibleInstructors(
    @Query(new ZodValidationPipe(eligibleInstructorQuerySchema))
    query: EligibleInstructorQuery,
  ): Promise<EligibleInstructorList> {
    return this.registrarService.eligibleInstructors(query);
  }

  @Get("intakes")
  @RequirePermissions("intake:read")
  @ApiOkResponse({ description: "Lists intakes with status and course-track filters." })
  listIntakes(
    @Query(new ZodValidationPipe(intakeListQuerySchema)) query: IntakeListQuery,
  ): Promise<IntakeList> {
    return this.registrarService.listIntakes(query);
  }

  @Post("intakes")
  @RequirePermissions("intake:create")
  @ApiCreatedResponse({ description: "Creates an intake." })
  createIntake(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(createIntakeSchema)) input: CreateIntakeInput,
  ): Promise<Intake> {
    return this.registrarService.createIntake(actor, input);
  }

  @Patch("intakes/:id")
  @RequirePermissions("intake:update")
  @ApiOkResponse({ description: "Updates an intake or advances its status." })
  updateIntake(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) intakeId: string,
    @Body(new ZodValidationPipe(updateIntakeSchema)) input: UpdateIntakeInput,
  ): Promise<Intake> {
    return this.registrarService.updateIntake(actor, intakeId, input);
  }

  @Get("intakes/:id/enrollments")
  @RequirePermissions("intake:read")
  @ApiOkResponse({ description: "Lists a paginated intake roster." })
  listIntakeEnrollments(
    @Param("id", new ParseUUIDPipe()) intakeId: string,
    @Query(new ZodValidationPipe(intakeEnrollmentListQuerySchema))
    query: IntakeEnrollmentListQuery,
  ): Promise<IntakeEnrollmentList> {
    return this.registrarService.listIntakeEnrollments(intakeId, query);
  }

  @Get("intakes/:id/eligible-candidates")
  @RequirePermissions("enrollment:manage")
  @ApiOkResponse({ description: "Searches eligible student candidates for an intake." })
  eligibleCandidates(
    @Param("id", new ParseUUIDPipe()) intakeId: string,
    @Query(new ZodValidationPipe(eligibleCandidateQuerySchema)) query: EligibleCandidateQuery,
  ): Promise<EligibleCandidateList> {
    return this.registrarService.eligibleCandidates(intakeId, query);
  }

  @Post("intakes/:id/enrollments")
  @RequirePermissions("enrollment:manage")
  @ApiCreatedResponse({ description: "Enrolls candidates by ID or service number." })
  enrollCandidates(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) intakeId: string,
    @Body(new ZodValidationPipe(createIntakeEnrollmentsSchema))
    input: CreateIntakeEnrollmentsInput,
  ): Promise<IntakeEnrollment[]> {
    return this.registrarService.enrollCandidates(actor, intakeId, input);
  }

  @Post("intakes/:id/enrollments/validate")
  @RequirePermissions("enrollment:manage")
  @ApiOkResponse({ description: "Validates CSV service numbers without changing enrollment data." })
  validateEnrollmentImport(
    @Param("id", new ParseUUIDPipe()) intakeId: string,
    @Body(new ZodValidationPipe(validateIntakeServiceNumbersSchema))
    input: ValidateIntakeServiceNumbersInput,
  ): Promise<IntakeServiceNumberValidationList> {
    return this.registrarService.validateEnrollmentImport(intakeId, input);
  }

  @Get("intakes/:id/schedulable-exams")
  @RequirePermissions("exam:schedule")
  @ApiOkResponse({ description: "Lists assessment metadata not yet scheduled for this intake." })
  schedulableExams(
    @Param("id", new ParseUUIDPipe()) intakeId: string,
  ): Promise<SchedulableExamList> {
    return this.registrarService.schedulableExams(intakeId);
  }

  @Post("intakes/:id/exam-schedules")
  @RequirePermissions("exam:schedule")
  @ApiCreatedResponse({ description: "Creates an exam schedule for an intake." })
  createExamSchedule(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) intakeId: string,
    @Body(new ZodValidationPipe(createExamScheduleSchema)) input: CreateExamScheduleInput,
  ): Promise<ExamScheduleList["items"][number]> {
    return this.registrarService.createExamSchedule(actor, intakeId, input);
  }

  @Patch("enrollments/:enrollmentId")
  @RequirePermissions("enrollment:manage")
  @ApiOkResponse({ description: "Transfers an enrollment or changes its status." })
  updateIntakeEnrollment(
    @CurrentUser() actor: AuthUser,
    @Param("enrollmentId", new ParseUUIDPipe()) enrollmentId: string,
    @Body(new ZodValidationPipe(updateIntakeEnrollmentSchema))
    input: UpdateIntakeEnrollmentInput,
  ): Promise<IntakeEnrollment> {
    return this.registrarService.updateIntakeEnrollment(actor, enrollmentId, input);
  }

  @Get("intakes/:id/assignments")
  @RequirePermissions("course:structure_read")
  @ApiOkResponse({
    description: "Returns intake modules and assigned instructor profile metadata.",
  })
  listIntakeAssignments(
    @Param("id", new ParseUUIDPipe()) intakeId: string,
  ): Promise<IntakeAssignments> {
    return this.registrarService.listIntakeAssignments(intakeId);
  }

  @Put("intakes/:id/modules/:moduleId/instructors")
  @RequirePermissions("instructor:assign")
  @ApiOkResponse({ description: "Replaces instructors assigned to an intake module." })
  replaceModuleInstructors(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) intakeId: string,
    @Param("moduleId", new ParseUUIDPipe()) moduleId: string,
    @Body(new ZodValidationPipe(replaceModuleInstructorsSchema))
    input: ReplaceModuleInstructorsInput,
  ): Promise<IntakeAssignments> {
    return this.registrarService.replaceModuleInstructors(actor, intakeId, moduleId, input);
  }

  @Get("exam-schedules")
  @RequirePermissions("exam:schedule")
  @ApiOkResponse({ description: "Lists exam schedules with conflict and read-only lock status." })
  listExamSchedules(): Promise<ExamScheduleList> {
    return this.registrarService.listExamSchedules();
  }

  @Patch("exams/:examId/schedule")
  @RequirePermissions("exam:schedule")
  @ApiOkResponse({ description: "Updates an exam schedule without changing its lock status." })
  updateExamSchedule(
    @CurrentUser() actor: AuthUser,
    @Param("examId", new ParseUUIDPipe()) examId: string,
    @Body(new ZodValidationPipe(updateExamScheduleSchema)) input: UpdateExamScheduleInput,
  ): Promise<ExamScheduleList["items"][number]> {
    return this.registrarService.updateExamSchedule(actor, examId, input);
  }
}

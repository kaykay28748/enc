import {
  type AuthUser,
  type Course,
  type CreateExamScheduleInput,
  type CreateIntakeEnrollmentsInput,
  type CreateIntakeInput,
  type CreateModuleInput,
  type CreateTermInput,
  createExamScheduleSchema,
  createIntakeEnrollmentsSchema,
  createIntakeSchema,
  createModuleSchema,
  createTermSchema,
  type EligibleCandidateList,
  type EligibleCandidateQuery,
  type EligibleInstructorList,
  type EligibleInstructorQuery,
  type ExamScheduleList,
  eligibleCandidateQuerySchema,
  eligibleInstructorQuerySchema,
  type Intake,
  type IntakeAssignments,
  type IntakeEnrollment,
  type IntakeEnrollmentList,
  type IntakeEnrollmentListQuery,
  type IntakeList,
  type IntakeListQuery,
  type IntakeServiceNumberValidationList,
  intakeEnrollmentListQuerySchema,
  intakeListQuerySchema,
  type RegistrarCourseCreateInput,
  type RegistrarCourseSubject,
  type RegistrarCourseSubjectList,
  registrarCourseCreateSchema,
  type RegistrarStudentCreateInput,
  type RegistrarStudentListQuery,
  registrarStudentCreateSchema,
  registrarStudentListQuerySchema,
  type RegistrarSummary,
  type ReplaceModuleInstructorsInput,
  replaceModuleInstructorsSchema,
  type SchedulableExamList,
  type Term,
  type UserList,
  type UpdateExamScheduleInput,
  type UpdateIntakeEnrollmentInput,
  type UpdateIntakeInput,
  updateExamScheduleSchema,
  updateIntakeEnrollmentSchema,
  updateIntakeSchema,
  type ValidateIntakeServiceNumbersInput,
  validateIntakeServiceNumbersSchema,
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
import { TermsService } from "../terms/terms.service.js";
import { RegistrarService } from "./registrar.service.js";

@ApiTags("registrar")
@Controller("registrar")
export class RegistrarController {
  constructor(
    @Inject(RegistrarService) private readonly registrarService: RegistrarService,
    @Inject(TermsService) private readonly termsService: TermsService,
  ) {}

  @Get("summary")
  @RequirePermissions("intake:read")
  @ApiOkResponse({ description: "Returns registrar dashboard counts and upcoming exams." })
  summary(): Promise<RegistrarSummary> {
    return this.registrarService.summary();
  }

  @Get("students")
  @RequirePermissions("candidate:register")
  @ApiOkResponse({ description: "Lists candidate profiles for academic registration." })
  listStudents(
    @Query(new ZodValidationPipe(registrarStudentListQuerySchema))
    query: RegistrarStudentListQuery,
  ): Promise<UserList> {
    return this.registrarService.listStudents(query);
  }

  @Post("students")
  @RequirePermissions("candidate:register")
  @ApiCreatedResponse({ description: "Registers a candidate profile pending account activation." })
  registerStudent(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(registrarStudentCreateSchema))
    input: RegistrarStudentCreateInput,
  ): Promise<AuthUser> {
    return this.registrarService.registerStudent(actor, input);
  }

  @Post("terms")
  @RequirePermissions("term:create")
  @ApiCreatedResponse({ description: "Creates an academic term for promotional courses." })
  createTerm(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(createTermSchema)) input: CreateTermInput,
  ): Promise<Term> {
    return this.termsService.create(actor, input);
  }

  @Post("courses")
  @RequirePermissions("course:structure_manage")
  @ApiCreatedResponse({ description: "Creates a promotional course." })
  createCourse(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(registrarCourseCreateSchema))
    input: RegistrarCourseCreateInput,
  ): Promise<Course> {
    return this.registrarService.createPromotionalCourse(actor, input);
  }

  @Get("courses/:courseId/subjects")
  @RequirePermissions("course:structure_read")
  @ApiOkResponse({ description: "Lists subjects or programmes attached to a course." })
  listCourseSubjects(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ): Promise<RegistrarCourseSubjectList> {
    return this.registrarService.listCourseSubjects(courseId);
  }

  @Post("courses/:courseId/subjects")
  @RequirePermissions("course:structure_manage")
  @ApiCreatedResponse({ description: "Adds a subject or programme to a promotional course." })
  createCourseSubject(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(createModuleSchema)) input: CreateModuleInput,
  ): Promise<RegistrarCourseSubject> {
    return this.registrarService.createCourseSubject(actor, courseId, input);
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

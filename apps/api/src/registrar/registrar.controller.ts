import {
  type AuthUser,
  type Course,
  type CourseAssignments,
  type CreateExamScheduleInput,
  type CreateModuleInput,
  type CreateTermInput,
  createExamScheduleSchema,
  createModuleSchema,
  createTermSchema,
  type EligibleInstructorList,
  type EligibleInstructorQuery,
  type ExamScheduleList,
  eligibleInstructorQuerySchema,
  type PinIssueResult,
  type RegistrarCourseCreateInput,
  type RegistrarCourseSubjectList,
  type RegistrarOfferingCreateInput,
  type RegistrarPromotionalCourse,
  type RegistrarPromotionalCourseList,
  type RegistrarPromotionalSubject,
  type RegistrarPromotionalSubjectList,
  type RegistrarStudentCreateInput,
  type RegistrarStudentListQuery,
  type RegistrarSummary,
  type ReplaceModuleInstructorsInput,
  registrarCourseCreateSchema,
  registrarOfferingCreateSchema,
  registrarStudentCreateSchema,
  registrarStudentListQuerySchema,
  replaceModuleInstructorsSchema,
  type SchedulableExamList,
  type Term,
  type UpdateExamLockInput,
  type UpdateExamScheduleInput,
  type UserList,
  updateExamLockSchema,
  updateExamScheduleSchema,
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
  @RequirePermissions("course:structure_read")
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
  @ApiCreatedResponse({
    description: "Registers an active student and returns a one-time five-digit PIN.",
  })
  registerStudent(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(registrarStudentCreateSchema))
    input: RegistrarStudentCreateInput,
  ): Promise<PinIssueResult> {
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

  @Get("promotional-courses")
  @RequirePermissions("course:structure_read")
  @ApiOkResponse({ description: "Lists promotional course catalog entries." })
  listPromotionalCourses(): Promise<RegistrarPromotionalCourseList> {
    return this.registrarService.listPromotionalCourses();
  }

  @Post("promotional-courses")
  @RequirePermissions("course:structure_manage")
  @ApiCreatedResponse({ description: "Creates a promotional course catalog entry." })
  createPromotionalCourse(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(registrarCourseCreateSchema))
    input: RegistrarCourseCreateInput,
  ): Promise<RegistrarPromotionalCourse> {
    return this.registrarService.createPromotionalCourse(actor, input);
  }

  @Get("promotional-courses/:promotionalCourseId/subjects")
  @RequirePermissions("course:structure_read")
  @ApiOkResponse({ description: "Lists catalog subjects for a promotional course." })
  listPromotionalSubjects(
    @Param("promotionalCourseId", new ParseUUIDPipe()) promotionalCourseId: string,
  ): Promise<RegistrarPromotionalSubjectList> {
    return this.registrarService.listPromotionalSubjects(promotionalCourseId);
  }

  @Post("promotional-courses/:promotionalCourseId/subjects")
  @RequirePermissions("course:structure_manage")
  @ApiCreatedResponse({ description: "Adds a catalog subject to a promotional course." })
  createPromotionalSubject(
    @CurrentUser() actor: AuthUser,
    @Param("promotionalCourseId", new ParseUUIDPipe()) promotionalCourseId: string,
    @Body(new ZodValidationPipe(createModuleSchema)) input: CreateModuleInput,
  ): Promise<RegistrarPromotionalSubject> {
    return this.registrarService.createPromotionalSubject(actor, promotionalCourseId, input);
  }

  @Post("promotional-courses/:promotionalCourseId/offerings")
  @RequirePermissions("course:structure_manage")
  @ApiCreatedResponse({ description: "Creates a dated offering with sections from the catalog." })
  createCourseOffering(
    @CurrentUser() actor: AuthUser,
    @Param("promotionalCourseId", new ParseUUIDPipe()) promotionalCourseId: string,
    @Body(new ZodValidationPipe(registrarOfferingCreateSchema))
    input: RegistrarOfferingCreateInput,
  ): Promise<Course> {
    return this.registrarService.createCourseOffering(actor, promotionalCourseId, input);
  }

  @Get("courses/:courseId/subjects")
  @RequirePermissions("course:structure_read")
  @ApiOkResponse({ description: "Lists subjects copied into a course offering." })
  listCourseSubjects(
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ): Promise<RegistrarCourseSubjectList> {
    return this.registrarService.listCourseSubjects(courseId);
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

  @Get("courses/:courseId/assignments")
  @RequirePermissions("course:structure_read")
  @ApiOkResponse({
    description: "Returns course subjects and assigned instructor profile metadata.",
  })
  listCourseAssignments(
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ): Promise<CourseAssignments> {
    return this.registrarService.listCourseAssignments(courseId);
  }

  @Put("courses/:courseId/modules/:moduleId/instructors")
  @RequirePermissions("instructor:assign")
  @ApiOkResponse({ description: "Replaces instructors assigned to a course subject." })
  replaceModuleInstructors(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("moduleId", new ParseUUIDPipe()) moduleId: string,
    @Body(new ZodValidationPipe(replaceModuleInstructorsSchema))
    input: ReplaceModuleInstructorsInput,
  ): Promise<CourseAssignments> {
    return this.registrarService.replaceModuleInstructors(actor, courseId, moduleId, input);
  }

  @Get("courses/:courseId/schedulable-exams")
  @RequirePermissions("exam:schedule")
  @ApiOkResponse({ description: "Lists assessment metadata not yet scheduled for this course." })
  schedulableExams(
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ): Promise<SchedulableExamList> {
    return this.registrarService.schedulableExams(courseId);
  }

  @Post("courses/:courseId/exam-schedules")
  @RequirePermissions("exam:schedule")
  @ApiCreatedResponse({ description: "Creates an exam schedule for a course." })
  createExamSchedule(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(createExamScheduleSchema)) input: CreateExamScheduleInput,
  ): Promise<ExamScheduleList["items"][number]> {
    return this.registrarService.createExamSchedule(actor, courseId, input);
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

  @Patch("exams/:examId/lock")
  @RequirePermissions("exam:schedule")
  @ApiOkResponse({ description: "Approves and locks or unlocks an exam schedule." })
  updateExamLock(
    @CurrentUser() actor: AuthUser,
    @Param("examId", new ParseUUIDPipe()) examId: string,
    @Body(new ZodValidationPipe(updateExamLockSchema)) input: UpdateExamLockInput,
  ): Promise<ExamScheduleList["items"][number]> {
    return this.registrarService.updateExamLock(actor, examId, input);
  }
}

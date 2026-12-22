import {
  type AddQuestionBankQuestionsInput,
  type AssessmentAttempt,
  type AssessmentDetail,
  type AssessmentList,
  type AttemptList,
  type AuthUser,
  addQuestionBankQuestionsSchema,
  type CopyQuestionToPoolInput,
  type CreateAssessmentInput,
  type CreateLessonInput,
  type CreateModuleInput,
  type CreateQuestionPoolInput,
  copyQuestionToPoolSchema,
  createAssessmentSchema,
  createLessonSchema,
  createModuleSchema,
  createQuestionPoolSchema,
  type GradeAttemptInput,
  gradeAttemptSchema,
  type Lesson,
  type Module,
  type ModuleList,
  type QuestionBankQuestionList,
  type QuestionPoolList,
  type QuestionType,
  type ReorderLessonsInput,
  type ReorderModulesInput,
  type ReviewAssessmentInput,
  reorderLessonsSchema,
  reorderModulesSchema,
  reviewAssessmentSchema,
  type SubmitAttemptInput,
  submitAttemptSchema,
  type UpdateAssessmentInput,
  type UpdateLessonInput,
  type UpdateModuleInput,
  type UpdateQuestionBankQuestionInput,
  type UpdateQuestionPoolInput,
  updateAssessmentSchema,
  updateLessonSchema,
  updateModuleSchema,
  updateQuestionBankQuestionSchema,
  updateQuestionPoolSchema,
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
  Query,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../common/decorators/current-user.decorator.js";
import { RequirePermissions } from "../common/decorators/permissions.decorator.js";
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
  @RequirePermissions("content:manage")
  @ApiCreatedResponse({ description: "Creates a module in a course." })
  createModule(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(createModuleSchema)) input: CreateModuleInput,
  ): Promise<Module> {
    return this.contentService.createModule(actor, courseId, input);
  }

  @Put("reorder")
  @RequirePermissions("content:manage")
  @ApiOkResponse({ description: "Reorders modules in a course." })
  reorderModules(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(reorderModulesSchema)) input: ReorderModulesInput,
  ): Promise<ModuleList> {
    return this.contentService.reorderModules(actor, courseId, input);
  }

  @Patch(":moduleId")
  @RequirePermissions("content:manage")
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
  @RequirePermissions("content:manage")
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
  @RequirePermissions("content:manage")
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
  @RequirePermissions("content:manage")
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
  @RequirePermissions("content:manage")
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
  @RequirePermissions("content:manage")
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

@ApiTags("assessments")
@Controller("courses/:courseId/assessments")
export class AssessmentController {
  constructor(@Inject(ContentService) private readonly contentService: ContentService) {}

  @Get()
  @ApiOkResponse({ description: "Lists assessments available in a course." })
  list(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ): Promise<AssessmentList> {
    return this.contentService.listAssessments(actor, courseId);
  }

  @Post()
  @RequirePermissions("assessment:manage")
  @ApiCreatedResponse({ description: "Creates an assessment." })
  create(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(createAssessmentSchema)) input: CreateAssessmentInput,
  ): Promise<AssessmentDetail> {
    return this.contentService.createAssessment(actor, courseId, input);
  }

  @Get(":assessmentId")
  @ApiOkResponse({
    description: "Returns assessment details without exposing student answer keys.",
  })
  get(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assessmentId", new ParseUUIDPipe()) assessmentId: string,
  ): Promise<AssessmentDetail> {
    return this.contentService.getAssessment(actor, courseId, assessmentId);
  }

  @Patch(":assessmentId")
  @RequirePermissions("assessment:manage")
  @ApiOkResponse({ description: "Updates an assessment before attempts have started." })
  update(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assessmentId", new ParseUUIDPipe()) assessmentId: string,
    @Body(new ZodValidationPipe(updateAssessmentSchema)) input: UpdateAssessmentInput,
  ): Promise<AssessmentDetail> {
    return this.contentService.updateAssessment(actor, courseId, assessmentId, input);
  }

  @Delete(":assessmentId")
  @RequirePermissions("assessment:manage")
  @HttpCode(204)
  @ApiNoContentResponse({ description: "Deletes an assessment and its attempts." })
  async remove(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assessmentId", new ParseUUIDPipe()) assessmentId: string,
  ): Promise<void> {
    await this.contentService.removeAssessment(actor, courseId, assessmentId);
  }

  @Put(":assessmentId/submit")
  @RequirePermissions("assessment:manage")
  @ApiOkResponse({ description: "Submits an assessment for exam-officer approval." })
  submitForApproval(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assessmentId", new ParseUUIDPipe()) assessmentId: string,
  ): Promise<AssessmentDetail> {
    return this.contentService.submitForApproval(actor, courseId, assessmentId);
  }

  @Put(":assessmentId/review")
  @RequirePermissions("assessment:approve")
  @ApiOkResponse({ description: "Approves or rejects a submitted assessment." })
  review(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assessmentId", new ParseUUIDPipe()) assessmentId: string,
    @Body(new ZodValidationPipe(reviewAssessmentSchema)) input: ReviewAssessmentInput,
  ): Promise<AssessmentDetail> {
    return this.contentService.reviewAssessment(actor, courseId, assessmentId, input);
  }

  @Post(":assessmentId/attempts")
  @Roles("STUDENT")
  @ApiCreatedResponse({ description: "Starts or resumes a student's assessment attempt." })
  startAttempt(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assessmentId", new ParseUUIDPipe()) assessmentId: string,
  ): Promise<AssessmentAttempt> {
    return this.contentService.startAttempt(actor, courseId, assessmentId);
  }

  @Get(":assessmentId/attempts")
  @ApiOkResponse({
    description: "Lists attempts for instructors or the current student's attempts.",
  })
  attempts(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assessmentId", new ParseUUIDPipe()) assessmentId: string,
  ): Promise<AttemptList> {
    return this.contentService.listAttempts(actor, courseId, assessmentId);
  }

  @Put(":assessmentId/attempts/:attemptId/save")
  @Roles("STUDENT")
  @ApiOkResponse({ description: "Saves answers for an in-progress attempt without submitting." })
  saveAttemptProgress(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assessmentId", new ParseUUIDPipe()) assessmentId: string,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
    @Body(new ZodValidationPipe(submitAttemptSchema)) input: SubmitAttemptInput,
  ): Promise<AssessmentAttempt> {
    return this.contentService.saveAttemptProgress(actor, courseId, assessmentId, attemptId, input);
  }

  @Put(":assessmentId/attempts/:attemptId/submit")
  @Roles("STUDENT")
  @ApiOkResponse({ description: "Submits answers for an in-progress attempt." })
  submitAttempt(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assessmentId", new ParseUUIDPipe()) assessmentId: string,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
    @Body(new ZodValidationPipe(submitAttemptSchema)) input: SubmitAttemptInput,
  ): Promise<AssessmentAttempt> {
    return this.contentService.submitAttempt(actor, courseId, assessmentId, attemptId, input);
  }

  @Put(":assessmentId/attempts/:attemptId/grade")
  @RequirePermissions("assessment:manage")
  @ApiOkResponse({ description: "Grades short-answer responses for an attempt." })
  gradeAttempt(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assessmentId", new ParseUUIDPipe()) assessmentId: string,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
    @Body(new ZodValidationPipe(gradeAttemptSchema)) input: GradeAttemptInput,
  ): Promise<AssessmentAttempt> {
    return this.contentService.gradeAttempt(actor, courseId, assessmentId, attemptId, input);
  }
}

@ApiTags("question bank")
@Controller("courses/:courseId/question-pools")
export class QuestionBankController {
  constructor(@Inject(ContentService) private readonly contentService: ContentService) {}

  @Get()
  @RequirePermissions("assessment:manage")
  @ApiOkResponse({ description: "Lists question pools in a course." })
  list(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ): Promise<QuestionPoolList> {
    return this.contentService.listQuestionPools(actor, courseId);
  }

  @Post()
  @RequirePermissions("assessment:manage")
  @ApiCreatedResponse({ description: "Creates a question pool in a course." })
  create(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(createQuestionPoolSchema)) input: CreateQuestionPoolInput,
  ): Promise<QuestionPoolList["items"][number]> {
    return this.contentService.createQuestionPool(actor, courseId, input);
  }

  @Patch(":poolId")
  @RequirePermissions("assessment:manage")
  @ApiOkResponse({ description: "Updates a question pool, including subpool placement." })
  updatePool(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("poolId", new ParseUUIDPipe()) poolId: string,
    @Body(new ZodValidationPipe(updateQuestionPoolSchema)) input: UpdateQuestionPoolInput,
  ): Promise<QuestionPoolList["items"][number]> {
    return this.contentService.updateQuestionPool(actor, courseId, poolId, input);
  }

  @Delete(":poolId")
  @RequirePermissions("assessment:manage")
  @HttpCode(204)
  @ApiNoContentResponse({ description: "Deletes an empty or confirmed question pool." })
  async removePool(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("poolId", new ParseUUIDPipe()) poolId: string,
    @Query("force") force?: string,
  ): Promise<void> {
    await this.contentService.removeQuestionPool(actor, courseId, poolId, force === "true");
  }

  @Get("search/questions")
  @RequirePermissions("assessment:manage")
  @ApiOkResponse({ description: "Searches all bank questions across pools in a course." })
  searchQuestions(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Query("q") q?: string,
    @Query("type") type?: QuestionType,
    @Query("poolId") poolId?: string,
    @Query("archived") archived?: string,
  ): Promise<QuestionBankQuestionList> {
    return this.contentService.searchQuestionBank(actor, courseId, {
      q,
      type,
      poolId,
      archived: archived === undefined ? undefined : archived === "true",
    });
  }

  @Get(":poolId/questions")
  @RequirePermissions("assessment:manage")
  @ApiOkResponse({ description: "Lists and filters questions in a course question pool." })
  listQuestions(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("poolId", new ParseUUIDPipe()) poolId: string,
    @Query("q") q?: string,
    @Query("type") type?: QuestionType,
    @Query("includeSubPools") includeSubPools?: string,
    @Query("includeArchived") includeArchived?: string,
  ): Promise<QuestionBankQuestionList> {
    return this.contentService.listQuestionBankQuestions(actor, courseId, poolId, {
      q,
      type,
      includeSubPools: includeSubPools === "true",
      includeArchived: includeArchived === "true",
    });
  }

  @Post(":poolId/questions")
  @RequirePermissions("assessment:manage")
  @ApiCreatedResponse({ description: "Adds questions to a course question pool." })
  addQuestions(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("poolId", new ParseUUIDPipe()) poolId: string,
    @Body(new ZodValidationPipe(addQuestionBankQuestionsSchema))
    input: AddQuestionBankQuestionsInput,
  ): Promise<QuestionBankQuestionList> {
    return this.contentService.addQuestionBankQuestions(actor, courseId, poolId, input);
  }

  @Patch(":poolId/questions/:questionId")
  @RequirePermissions("assessment:manage")
  @ApiOkResponse({ description: "Updates or archives a question in the bank." })
  updateQuestion(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("poolId", new ParseUUIDPipe()) poolId: string,
    @Param("questionId", new ParseUUIDPipe()) questionId: string,
    @Body(new ZodValidationPipe(updateQuestionBankQuestionSchema))
    input: UpdateQuestionBankQuestionInput,
  ): Promise<QuestionBankQuestionList["items"][number]> {
    return this.contentService.updateQuestionBankQuestion(
      actor,
      courseId,
      poolId,
      questionId,
      input,
    );
  }

  @Post(":poolId/questions/:questionId/copy")
  @RequirePermissions("assessment:manage")
  @ApiCreatedResponse({ description: "Copies a question into another pool." })
  copyQuestion(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("poolId", new ParseUUIDPipe()) poolId: string,
    @Param("questionId", new ParseUUIDPipe()) questionId: string,
    @Body(new ZodValidationPipe(copyQuestionToPoolSchema)) input: CopyQuestionToPoolInput,
  ): Promise<QuestionBankQuestionList["items"][number]> {
    return this.contentService.duplicateQuestionBankQuestion(
      actor,
      courseId,
      poolId,
      questionId,
      input,
    );
  }

  @Delete(":poolId/questions/:questionId")
  @RequirePermissions("assessment:manage")
  @HttpCode(204)
  @ApiNoContentResponse({
    description: "Deletes a bank question that is not referenced by assessments.",
  })
  async removeQuestion(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("poolId", new ParseUUIDPipe()) poolId: string,
    @Param("questionId", new ParseUUIDPipe()) questionId: string,
  ): Promise<void> {
    await this.contentService.removeQuestionBankQuestion(actor, courseId, poolId, questionId);
  }
}

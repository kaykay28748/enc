import {
  type AdjustFinalGradeInput,
  type AuthUser,
  adjustFinalGradeSchema,
  type ExamOfficerAssessmentList,
  type ExamOfficerReports,
  type ExamOfficerSummary,
  type ReopenResultsInput,
  type ReturnResultsInput,
  type ReviewCorrectionRequestInput,
  reopenResultsSchema,
  returnResultsSchema,
  reviewCorrectionRequestSchema,
  type VerifyResultsInput,
  verifyResultsSchema,
} from "@enc/contracts";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { CurrentUser } from "../common/decorators/current-user.decorator.js";
import { RequirePermissions } from "../common/decorators/permissions.decorator.js";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe.js";
import { ExamOfficerService } from "./exam-officer.service.js";

const STATUSES = ["DRAFT", "PENDING_APPROVAL", "PUBLISHED", "ALL"] as const;
type Status = (typeof STATUSES)[number];
const prepareSchema = z.object({ courseId: z.string().uuid(), termId: z.string().uuid() }).strict();
const noteSchema = z.object({ note: z.string().trim().max(2000).optional() }).strict();

@ApiTags("exam officer")
@Controller("exam-officer")
export class ExamOfficerController {
  constructor(
    @Inject(ExamOfficerService) private readonly examOfficerService: ExamOfficerService,
  ) {}

  @Get("summary")
  @RequirePermissions("assessment:approve")
  @ApiOkResponse({ description: "Returns assessment approval and exam scheduling workload." })
  summary(@CurrentUser() _actor: AuthUser): Promise<ExamOfficerSummary> {
    return this.examOfficerService.summary();
  }

  @Get("reports")
  @RequirePermissions("results:read")
  @ApiOkResponse({ description: "Returns exam officer reporting aggregates." })
  reports(@Query("termId") termId?: string): Promise<ExamOfficerReports> {
    const parsed = termId ? z.string().uuid().safeParse(termId) : null;
    if (parsed && !parsed.success) throw new BadRequestException("Invalid termId.");
    return this.examOfficerService.reports(parsed?.success ? parsed.data : undefined);
  }

  @Get("assessments")
  @RequirePermissions("assessment:approve")
  @ApiOkResponse({ description: "Lists assessments for exam-officer review." })
  assessments(@Query("status") status?: string): Promise<ExamOfficerAssessmentList> {
    const filter = (status ?? "PENDING_APPROVAL").toUpperCase();
    if (!STATUSES.includes(filter as Status))
      throw new BadRequestException("Unknown assessment status filter.");
    return this.examOfficerService.assessments(filter as Status);
  }

  @Get("result-submissions")
  @RequirePermissions("results:read")
  listResultSubmissions(@Query("status") status?: string) {
    return this.examOfficerService.listResultSubmissions(status);
  }

  @Get("result-submissions/:id")
  @RequirePermissions("results:read")
  getResultSubmission(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.examOfficerService.getResultSubmission(id);
  }

  @Post("result-submissions/prepare")
  @RequirePermissions("results:verify")
  prepare(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(prepareSchema)) body: { courseId: string; termId: string },
  ) {
    return this.examOfficerService.createOrRefreshSubmission(actor.id, body.courseId, body.termId);
  }

  @Put("result-submissions/:id/verify")
  @RequirePermissions("results:verify")
  verify(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(verifyResultsSchema)) body: VerifyResultsInput,
  ) {
    return this.examOfficerService.reviewSubmission(actor.id, id, "VERIFY", body?.note);
  }

  @Put("result-submissions/:id/return")
  @RequirePermissions("results:verify")
  returnForCorrection(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(returnResultsSchema)) body: ReturnResultsInput,
  ) {
    return this.examOfficerService.reviewSubmission(actor.id, id, "RETURN", body.note);
  }

  @Put("result-submissions/:id/approve")
  @RequirePermissions("results:approve")
  approve(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(noteSchema)) body: { note?: string },
  ) {
    return this.examOfficerService.reviewSubmission(actor.id, id, "APPROVE", body?.note);
  }

  @Put("result-submissions/:id/lock")
  @RequirePermissions("results:lock")
  lock(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(noteSchema)) body: { note?: string },
  ) {
    return this.examOfficerService.reviewSubmission(actor.id, id, "LOCK", body?.note);
  }

  @Put("result-submissions/:id/publish")
  @RequirePermissions("results:publish")
  publish(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(noteSchema)) body: { note?: string },
  ) {
    return this.examOfficerService.reviewSubmission(actor.id, id, "PUBLISH", body?.note);
  }

  @Put("result-submissions/:id/reopen")
  @RequirePermissions("results:lock")
  reopen(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(reopenResultsSchema)) body: ReopenResultsInput,
  ) {
    return this.examOfficerService.reviewSubmission(actor.id, id, "REOPEN", body.reason);
  }

  @Put("result-submissions/:id/records/:recordId/adjust")
  @RequirePermissions("grade:override")
  adjust(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("recordId", new ParseUUIDPipe()) recordId: string,
    @Body(new ZodValidationPipe(adjustFinalGradeSchema)) body: AdjustFinalGradeInput,
  ) {
    return this.examOfficerService.adjustResultRecord(actor.id, id, recordId, body);
  }

  @Get("corrections")
  @RequirePermissions("results:correct")
  corrections(@Query("status") status?: string) {
    return this.examOfficerService.listCorrections(status);
  }

  @Put("corrections/:id/review")
  @RequirePermissions("results:correct")
  reviewCorrection(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(reviewCorrectionRequestSchema)) body: ReviewCorrectionRequestInput,
  ) {
    return this.examOfficerService.reviewCorrection(actor.id, id, body.decision, body.note);
  }

  @Get("audit")
  @RequirePermissions("audit:read")
  audit() {
    return this.examOfficerService.listAudit();
  }
}

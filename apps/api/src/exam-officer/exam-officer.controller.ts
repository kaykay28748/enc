import type { AuthUser, ExamOfficerAssessmentList, ExamOfficerSummary } from "@enc/contracts";
import { BadRequestException, Controller, Get, Inject, Query } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../common/decorators/current-user.decorator.js";
import { RequirePermissions } from "../common/decorators/permissions.decorator.js";
import { ExamOfficerService } from "./exam-officer.service.js";

const STATUSES = ["DRAFT", "PENDING_APPROVAL", "PUBLISHED", "ALL"] as const;
type Status = (typeof STATUSES)[number];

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

  @Get("assessments")
  @RequirePermissions("assessment:approve")
  @ApiOkResponse({ description: "Lists assessments for exam-officer review." })
  assessments(@Query("status") status?: string): Promise<ExamOfficerAssessmentList> {
    const filter = (status ?? "PENDING_APPROVAL").toUpperCase();
    if (!STATUSES.includes(filter as Status)) {
      throw new BadRequestException("Unknown assessment status filter.");
    }
    return this.examOfficerService.assessments(filter as Status);
  }
}

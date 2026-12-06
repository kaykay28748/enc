import {
  type AuthUser,
  type ExamScheduleList,
  type IntakeAssignments,
  type ReplaceModuleInstructorsInput,
  type UpdateExamScheduleInput,
  replaceModuleInstructorsSchema,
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
  Put,
} from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../common/decorators/current-user.decorator.js";
import { RequirePermissions } from "../common/decorators/permissions.decorator.js";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe.js";
import { RegistrarService } from "./registrar.service.js";

@ApiTags("registrar")
@Controller("registrar")
export class RegistrarController {
  constructor(@Inject(RegistrarService) private readonly registrarService: RegistrarService) {}

  @Get("intakes/:id/assignments")
  @RequirePermissions("course:structure_read")
  @ApiOkResponse({ description: "Returns intake modules and assigned instructor profile metadata." })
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

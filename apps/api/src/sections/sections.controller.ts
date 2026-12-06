import {
  type AuthUser,
  type CreateSectionInput,
  createSectionSchema,
  type Section,
  type SectionList,
  type UpdateSectionInput,
  updateSectionSchema,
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
} from "@nestjs/common";
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../common/decorators/current-user.decorator.js";
import { RequirePermissions } from "../common/decorators/permissions.decorator.js";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe.js";
import { SectionsService } from "./sections.service.js";

@ApiTags("sections")
@RequirePermissions("course:manage")
@Controller("courses/:courseId/sections")
export class SectionsController {
  constructor(@Inject(SectionsService) private readonly sectionsService: SectionsService) {}

  @Get()
  @ApiOkResponse({ description: "Lists the sections of a course." })
  list(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
  ): Promise<SectionList> {
    return this.sectionsService.list(actor, courseId);
  }

  @Post()
  @ApiCreatedResponse({ description: "Creates a section in a course." })
  create(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Body(new ZodValidationPipe(createSectionSchema)) input: CreateSectionInput,
  ): Promise<Section> {
    return this.sectionsService.create(actor, courseId, input);
  }

  @Patch(":sectionId")
  @ApiOkResponse({ description: "Renames a section." })
  update(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("sectionId", new ParseUUIDPipe()) sectionId: string,
    @Body(new ZodValidationPipe(updateSectionSchema)) input: UpdateSectionInput,
  ): Promise<Section> {
    return this.sectionsService.update(actor, courseId, sectionId, input);
  }

  @Delete(":sectionId")
  @HttpCode(204)
  @ApiNoContentResponse({ description: "Deletes an empty section." })
  async remove(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("sectionId", new ParseUUIDPipe()) sectionId: string,
  ): Promise<void> {
    await this.sectionsService.remove(actor, courseId, sectionId);
  }
}

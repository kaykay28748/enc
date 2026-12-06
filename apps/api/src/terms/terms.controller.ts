import {
  type AuthUser,
  type CreateTermInput,
  createTermSchema,
  type Term,
  type TermList,
  type TermListQuery,
  termListQuerySchema,
  type UpdateTermInput,
  updateTermSchema,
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
import { TermsService } from "./terms.service.js";

@ApiTags("terms")
@Controller("terms")
export class TermsController {
  constructor(@Inject(TermsService) private readonly termsService: TermsService) {}

  @Get()
  @ApiOkResponse({ description: "Lists academic terms." })
  list(@Query(new ZodValidationPipe(termListQuerySchema)) query: TermListQuery): Promise<TermList> {
    return this.termsService.list(query);
  }

  @Post()
  @RequirePermissions("cohort:manage")
  @ApiCreatedResponse({ description: "Creates an academic term." })
  create(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(createTermSchema)) input: CreateTermInput,
  ): Promise<Term> {
    return this.termsService.create(actor, input);
  }

  @Patch(":id")
  @RequirePermissions("cohort:manage")
  @ApiOkResponse({ description: "Updates an academic term." })
  update(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateTermSchema)) input: UpdateTermInput,
  ): Promise<Term> {
    return this.termsService.update(actor, id, input);
  }

  @Post(":id/archive")
  @RequirePermissions("cohort:manage")
  @ApiOkResponse({ description: "Archives a term and its courses." })
  archive(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<Term> {
    return this.termsService.setArchived(actor, id, true);
  }

  @Post(":id/restore")
  @RequirePermissions("cohort:manage")
  @ApiOkResponse({ description: "Restores an archived term and its courses." })
  restore(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<Term> {
    return this.termsService.setArchived(actor, id, false);
  }
}

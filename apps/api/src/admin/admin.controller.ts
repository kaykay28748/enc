import {
  type AdminUserImportInput,
  type AdminUserListQuery,
  type AuditLogQuery,
  type AuthUser,
  adminUserImportSchema,
  adminUserListQuerySchema,
  auditLogQuerySchema,
  type ChangeAdminUserStatusInput,
  type CreateAdminUserInput,
  changeAdminUserStatusSchema,
  createAdminUserSchema,
  type ReplaceAdminUserRolesInput,
  type ReissuePinInput,
  type ResetCredentialsInput,
  replaceAdminUserRolesSchema,
  reissuePinSchema,
  resetCredentialsSchema,
  type UpdateAdminUserInput,
  updateAdminUserSchema,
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
  Req,
} from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { PinIssuanceService } from "../auth/pin-issuance.service.js";
import { CurrentUser } from "../common/decorators/current-user.decorator.js";
import { RequirePermissions } from "../common/decorators/permissions.decorator.js";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe.js";
import type { AuthRequest } from "../common/types/auth-request.js";
import { AdminService } from "./admin.service.js";

@ApiTags("admin")
@Controller("admin")
export class AdminController {
  constructor(
    @Inject(AdminService) private readonly admin: AdminService,
    @Inject(PinIssuanceService) private readonly pinIssuance: PinIssuanceService,
  ) {}

  @Get("system/summary")
  @RequirePermissions("system:health_read")
  @ApiOkResponse({ description: "System administration dashboard summary." })
  summary(@CurrentUser() actor: AuthUser) {
    return this.admin.getSystemSummary(actor.permissions.includes("audit:read"));
  }

  @Get("users")
  @RequirePermissions("user:read")
  @ApiOkResponse({ description: "Paginated user directory." })
  listUsers(@Query(new ZodValidationPipe(adminUserListQuerySchema)) query: AdminUserListQuery) {
    return this.admin.listUsers(query);
  }

  @Post("users/import/validate")
  @RequirePermissions("user:create")
  @ApiOkResponse({ description: "Validates candidate account rows before import." })
  validateImport(@Body(new ZodValidationPipe(adminUserImportSchema)) input: AdminUserImportInput) {
    return this.admin.validateImport(input);
  }

  @Post("users/import")
  @RequirePermissions("user:create")
  @ApiOkResponse({ description: "Creates accounts from validated CSV rows." })
  importUsers(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(adminUserImportSchema)) input: AdminUserImportInput,
    @Req() request: AuthRequest,
  ) {
    return this.admin.createUsers(actor, input, request);
  }

  @Post("users")
  @RequirePermissions("user:create")
  @ApiOkResponse({ description: "Creates an account and returns its temporary password once." })
  createUser(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(createAdminUserSchema)) input: CreateAdminUserInput,
    @Req() request: AuthRequest,
  ) {
    return this.admin.createUsers(actor, { users: [input] }, request);
  }

  @Patch("users/:id")
  @RequirePermissions("user:update")
  @ApiOkResponse({ description: "Updates non-academic account profile fields." })
  updateUser(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateAdminUserSchema)) input: UpdateAdminUserInput,
    @Req() request: AuthRequest,
  ) {
    return this.admin.updateUser(actor, id, input, request);
  }

  @Put("users/:id/roles")
  @RequirePermissions("user:role_assign")
  @ApiOkResponse({ description: "Replaces assigned roles without allowing self-role changes." })
  replaceRoles(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(replaceAdminUserRolesSchema)) input: ReplaceAdminUserRolesInput,
    @Req() request: AuthRequest,
  ) {
    return this.admin.replaceRoles(actor, id, input, request);
  }

  @Patch("users/:id/status")
  @RequirePermissions("user:status_change")
  @ApiOkResponse({ description: "Activates, suspends, or transfers an account." })
  changeStatus(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(changeAdminUserStatusSchema)) input: ChangeAdminUserStatusInput,
    @Req() request: AuthRequest,
  ) {
    return this.admin.changeStatus(actor, id, input, request);
  }

  @Post("users/:id/reset-credentials")
  @RequirePermissions("auth:reset_credentials")
  @ApiOkResponse({ description: "Resets the temporary password and revokes existing sessions." })
  resetCredentials(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(resetCredentialsSchema)) input: ResetCredentialsInput,
    @Req() request: AuthRequest,
  ) {
    return this.admin.resetCredentials(actor, id, input.reason, request);
  }

  @Post("users/:id/reissue-pin")
  @RequirePermissions("auth:pin_reissue")
  @ApiOkResponse({ description: "Reissues a five-digit student PIN after identity verification." })
  reissuePin(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(reissuePinSchema)) input: ReissuePinInput,
    @Req() request: AuthRequest,
  ) {
    return this.admin.reissuePin(actor, id, input, request);
  }

  @Post("pin-issuances/:id/acknowledge")
  @RequirePermissions("auth:pin_reissue")
  @ApiOkResponse({ description: "Records handover acknowledgement for a revealed PIN." })
  async acknowledgePinIssuance(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    await this.pinIssuance.acknowledgeIssuance(id, actor.id, actor.systemRole);
  }

  @Get("audit-logs")
  @RequirePermissions("audit:read")
  @ApiOkResponse({ description: "Read-only filtered audit log." })
  listAuditLogs(@Query(new ZodValidationPipe(auditLogQuerySchema)) query: AuditLogQuery) {
    return this.admin.listAuditLogs(query);
  }

  @Post("audit-logs/export")
  @RequirePermissions("audit:read")
  @ApiOkResponse({ description: "Exports filtered audit events and records the export." })
  exportAuditLogs(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(auditLogQuerySchema)) query: AuditLogQuery,
    @Req() request: AuthRequest,
  ) {
    return this.admin.exportAuditLogs(actor, query, request);
  }

  @Get("system/health")
  @RequirePermissions("system:health_read")
  @ApiOkResponse({ description: "Infrastructure, job, and backup diagnostics." })
  systemHealth() {
    return this.admin.getSystemHealth();
  }

  @Post("system/backups")
  @RequirePermissions("system:backup_trigger")
  @ApiOkResponse({ description: "Triggers a manual database backup." })
  triggerBackup(@CurrentUser() actor: AuthUser, @Req() request: AuthRequest) {
    return this.admin.triggerBackup(actor, request);
  }
}

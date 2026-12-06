import {
  type AuthUser,
  type UpdateUserRoleInput,
  type UpdateUserStatusInput,
  type UserList,
  type UserListQuery,
  updateUserRoleSchema,
  updateUserStatusSchema,
  userListQuerySchema,
} from "@enc/contracts";
import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Query } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../common/decorators/current-user.decorator.js";
import { RequirePermissions } from "../common/decorators/permissions.decorator.js";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe.js";
import { UsersService } from "./users.service.js";

@ApiTags("users")
@RequirePermissions("user:read")
@Controller("users")
export class UsersController {
  constructor(@Inject(UsersService) private readonly usersService: UsersService) {}

  @Get()
  @ApiOkResponse({ description: "Lists LMS users." })
  list(@Query(new ZodValidationPipe(userListQuerySchema)) query: UserListQuery): Promise<UserList> {
    return this.usersService.list(query);
  }

  @Patch(":id/role")
  @RequirePermissions("role:assign")
  @ApiOkResponse({ description: "Updates a user's system role." })
  updateRole(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateUserRoleSchema)) input: UpdateUserRoleInput,
  ): Promise<AuthUser> {
    return this.usersService.updateRole(actor, id, input.role);
  }

  @Patch(":id/status")
  @RequirePermissions("user:manage")
  @ApiOkResponse({ description: "Activates or deactivates a user." })
  updateStatus(
    @CurrentUser() actor: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateUserStatusSchema)) input: UpdateUserStatusInput,
  ): Promise<AuthUser> {
    return this.usersService.updateStatus(actor, id, input.isActive);
  }
}

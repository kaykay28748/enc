import { hasPermission, type Permission } from "@enc/contracts";
import { type CanActivate, type ExecutionContext, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PERMISSIONS_KEY } from "../decorators/permissions.decorator.js";
import type { AuthRequest } from "../types/auth-request.js";

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const roles = request.user?.roles?.length
      ? request.user.roles
      : request.user?.systemRole
        ? [request.user.systemRole]
        : [];
    return required.every((permission) => hasPermission(roles, permission));
  }
}

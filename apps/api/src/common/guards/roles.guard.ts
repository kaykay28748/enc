import { normalizeSystemRole, type SystemRole } from "@enc/contracts";
import { type CanActivate, type ExecutionContext, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ROLES_KEY } from "../decorators/roles.decorator.js";
import type { AuthRequest } from "../types/auth-request.js";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<SystemRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const roles = (
      request.user?.roles?.length
        ? request.user.roles
        : request.user?.systemRole
          ? [request.user.systemRole]
          : []
    ).map(normalizeSystemRole);
    const required = requiredRoles.map(normalizeSystemRole);
    return required.some((role) => roles.includes(role));
  }
}

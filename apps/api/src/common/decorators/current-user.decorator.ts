import type { AuthUser } from "@enc/contracts";
import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { AuthRequest } from "../types/auth-request.js";

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser => {
    const request = context.switchToHttp().getRequest<AuthRequest>();

    if (!request.user) {
      throw new Error("Authenticated request is missing a user.");
    }

    return request.user;
  },
);

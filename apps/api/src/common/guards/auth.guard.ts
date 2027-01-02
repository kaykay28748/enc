import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import { SessionService } from "../../auth/session.service.js";
import { toAuthUser } from "../../auth/user.mapper.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator.js";
import { type AuthRequest, readCookie } from "../types/auth-request.js";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const cookieName = this.configService.get<string>("SESSION_COOKIE_NAME") ?? "enc_session";
    const token = readCookie(request, cookieName);

    if (!token) {
      throw new UnauthorizedException("Authentication is required.");
    }

    const session = await this.sessions.get(token);

    if (!session) {
      throw new UnauthorizedException("Your session has expired.");
    }

    let user: Awaited<ReturnType<typeof this.prisma.user.findUnique>> | null = null;
    try {
      user = await this.prisma.user.findUnique({
        where: { id: session.userId },
        include: { userRoles: { select: { role: true } } },
      });
    } catch {
      // Backward-compatible fallback when role-migration has not been applied yet.
      user = await this.prisma.user.findUnique({ where: { id: session.userId } });
    }

    if (!user?.isActive) {
      await this.sessions.destroy(token);
      throw new UnauthorizedException("Your account is no longer active.");
    }

    const authUser = toAuthUser(user);
    const path = request.url.split("?")[0];
    const allowedWhilePasswordChangeRequired = new Set([
      "/api/v1/auth/me",
      "/api/v1/auth/change-password",
      "/api/v1/auth/logout",
    ]);

    if (authUser.mustChangePassword && !allowedWhilePasswordChangeRequired.has(path)) {
      throw new ForbiddenException("Change your temporary password before continuing.");
    }

    request.user = authUser;

    return true;
  }
}

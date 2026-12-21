import type { AuthConfig, AuthUser, DevLoginInput, PasswordLoginInput } from "@enc/contracts";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { User } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import { OidcService, type SsoProfile } from "./oidc.service.js";
import { verifyPassword } from "./password.js";
import { SessionService } from "./session.service.js";
import { resolveUserRoles, toAuthUser } from "./user.mapper.js";

export interface AuthenticatedSession {
  token: string;
  expiresAt: Date;
  user: AuthUser;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(OidcService) private readonly oidc: OidcService,
    @Inject(ConfigService) private readonly configService: ConfigService,
  ) {}

  getConfig(): AuthConfig {
    const devAuthConfigured = this.configService.get<boolean>("DEV_AUTH_ENABLED") ?? false;
    const isProduction = this.configService.get<string>("NODE_ENV") === "production";

    return {
      devAuthEnabled: devAuthConfigured && !isProduction,
      ssoEnabled: this.oidc.isEnabled(),
      passwordAuthEnabled: true,
    };
  }

  async passwordLogin(input: PasswordLoginInput): Promise<AuthenticatedSession> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      include: { userRoles: { select: { role: true } } },
    });

    if (
      !user ||
      !user.passwordHash ||
      !user.passwordSalt ||
      !user.isActive ||
      user.accountStatus !== "ACTIVE"
    ) {
      throw new UnauthorizedException("Email or password is incorrect.");
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      throw new UnauthorizedException("Email or password is incorrect.");
    }

    const valid = await verifyPassword(input.password, user.passwordSalt, user.passwordHash);
    if (!valid) {
      const updatedFailure = await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: { increment: 1 } },
        select: { failedLoginAttempts: true },
      });
      if (updatedFailure.failedLoginAttempts >= 5) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { lockedUntil: new Date(now.getTime() + 15 * 60 * 1000) },
        });
      }
      await this.recordAuthFailure(user.id, resolveUserRoles(user)[0] ?? user.systemRole);
      throw new UnauthorizedException("Email or password is incorrect.");
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: now },
      include: { userRoles: { select: { role: true } } },
    });
    const session = await this.sessions.create(user.id);
    await this.recordLogin(
      user.id,
      "password",
      resolveUserRoles(updatedUser)[0] ?? updatedUser.systemRole,
    );

    return { ...session, user: toAuthUser(updatedUser) };
  }

  async devLogin(input: DevLoginInput): Promise<AuthenticatedSession> {
    if (!this.getConfig().devAuthEnabled) {
      throw new ForbiddenException("Local development sign-in is disabled.");
    }

    let user: any;
    try {
      user = await this.prisma.user.upsert({
        where: { email: input.email },
        create: {
          email: input.email,
          displayName: input.displayName,
          systemRole: input.role,
          lastLoginAt: new Date(),
          userRoles: { create: { role: input.role } },
        },
        update: {
          displayName: input.displayName,
          systemRole: input.role,
          isActive: true,
          accountStatus: "ACTIVE",
          lastLoginAt: new Date(),
          userRoles: { deleteMany: {}, create: { role: input.role } },
        },
        include: { userRoles: { select: { role: true } } },
      });
    } catch {
      user = await this.prisma.user.upsert({
        where: { email: input.email },
        create: {
          email: input.email,
          displayName: input.displayName,
          systemRole: input.role,
          lastLoginAt: new Date(),
        },
        update: {
          displayName: input.displayName,
          systemRole: input.role,
          isActive: true,
          lastLoginAt: new Date(),
        },
      });
    }

    const session = await this.sessions.create(user.id);
    await this.recordLogin(user.id, "development", resolveUserRoles(user)[0] ?? user.systemRole);

    return {
      ...session,
      user: toAuthUser(user),
    };
  }

  async startSso(): Promise<{ url: URL; state: string }> {
    const { url, transaction } = await this.oidc.createAuthorizationRequest();
    return { url, state: transaction.state };
  }

  async completeSso(query: Record<string, unknown>): Promise<AuthenticatedSession> {
    const state = query.state;

    if (typeof state !== "string" || !state) {
      throw new BadRequestException("The SSO callback is missing a state value.");
    }

    const currentUrl = this.oidc.buildCallbackUrl(query);
    const profile = await this.oidc.completeAuthorization(currentUrl, state);
    const user = await this.resolveSsoUser(profile);
    const session = await this.sessions.create(user.id);
    await this.recordLogin(user.id, "sso", resolveUserRoles(user)[0] ?? user.systemRole);

    return {
      ...session,
      user: toAuthUser(user),
    };
  }

  async logout(token: string | undefined): Promise<void> {
    if (token) {
      await this.sessions.destroy(token);
    }
  }

  private async resolveSsoUser(profile: SsoProfile): Promise<any> {
    if (profile.emailVerified === false) {
      throw new UnauthorizedException("The SSO provider has not verified this email address.");
    }

    let userBySubject: any = null;
    try {
      userBySubject = await this.prisma.user.findUnique({
        where: { ssoSubject: profile.subject },
        include: { userRoles: { select: { role: true } } },
      });
    } catch {
      userBySubject = await this.prisma.user.findUnique({ where: { ssoSubject: profile.subject } });
    }

    if (userBySubject) {
      this.assertActive(userBySubject);
      try {
        return await this.prisma.user.update({
          where: { id: userBySubject.id },
          data: { lastLoginAt: new Date() },
          include: { userRoles: { select: { role: true } } },
        });
      } catch {
        return this.prisma.user.update({
          where: { id: userBySubject.id },
          data: { lastLoginAt: new Date() },
        });
      }
    }

    let userByEmail: any = null;
    try {
      userByEmail = await this.prisma.user.findUnique({
        where: { email: profile.email },
        include: { userRoles: { select: { role: true } } },
      });
    } catch {
      userByEmail = await this.prisma.user.findUnique({ where: { email: profile.email } });
    }

    if (userByEmail) {
      this.assertActive(userByEmail);
      if (userByEmail.ssoSubject && userByEmail.ssoSubject !== profile.subject) {
        throw new ForbiddenException("This account is already linked to a different SSO identity.");
      }
      try {
        return await this.prisma.user.update({
          where: { id: userByEmail.id },
          data: { ssoSubject: profile.subject, lastLoginAt: new Date() },
          include: { userRoles: { select: { role: true } } },
        });
      } catch {
        return this.prisma.user.update({
          where: { id: userByEmail.id },
          data: { ssoSubject: profile.subject, lastLoginAt: new Date() },
        });
      }
    }

    const autoProvision = this.configService.get<boolean>("OIDC_AUTO_PROVISION") ?? true;

    if (!autoProvision) {
      throw new ForbiddenException("No LMS account exists for this SSO identity.");
    }

    try {
      return await this.prisma.user.create({
        data: {
          email: profile.email,
          displayName: profile.displayName,
          ssoSubject: profile.subject,
          systemRole: "STUDENT",
          lastLoginAt: new Date(),
          userRoles: { create: { role: "STUDENT" } },
        },
        include: { userRoles: { select: { role: true } } },
      });
    } catch {
      return this.prisma.user.create({
        data: {
          email: profile.email,
          displayName: profile.displayName,
          ssoSubject: profile.subject,
          systemRole: "STUDENT",
          lastLoginAt: new Date(),
        },
      });
    }
  }

  private assertActive(user: User): void {
    if (!user.isActive || user.accountStatus !== "ACTIVE") {
      throw new ForbiddenException("This account has been deactivated.");
    }
  }

  private async recordLogin(
    userId: string,
    method: "development" | "sso" | "password",
    actorRole: string,
  ): Promise<void> {
    try {
      await this.prisma.auditEvent.create({
        data: {
          actorId: userId,
          actorRole,
          action: "auth.login",
          entityType: "User",
          entityId: userId,
          metadata: { method },
        },
      });
    } catch (error) {
      this.logger.warn(`Could not write login audit event: ${(error as Error).message}`);
    }
  }

  private async recordAuthFailure(userId: string, actorRole: string): Promise<void> {
    try {
      await this.prisma.auditEvent.create({
        data: {
          actorId: userId,
          actorRole,
          action: "auth.login_failed",
          entityType: "User",
          entityId: userId,
          metadata: { method: "password" },
        },
      });
    } catch (error) {
      this.logger.warn(`Could not write failed login audit event: ${(error as Error).message}`);
    }
  }
}

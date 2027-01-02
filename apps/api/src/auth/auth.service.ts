import type {
  AuthConfig,
  AuthUser,
  ChangePasswordInput,
  DevLoginInput,
  PasswordLoginInput,
  PinLoginInput,
} from "@enc/contracts";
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
import { hashPassword, verifyDummyPin, verifyPassword, verifyPin } from "./password.js";
import { type PinRateLimitRule, PinRateLimitService } from "./pin-rate-limit.service.js";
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
    @Inject(PinRateLimitService) private readonly rateLimits: PinRateLimitService,
  ) {}

  getConfig(): AuthConfig {
    const devAuthConfigured = this.configService.get<boolean>("DEV_AUTH_ENABLED") ?? false;
    const isProduction = this.configService.get<string>("NODE_ENV") === "production";

    return {
      devAuthEnabled: devAuthConfigured && !isProduction,
      ssoEnabled: this.oidc.isEnabled(),
      passwordAuthEnabled: true,
      pinAuthEnabled: true,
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

  async changePassword(userId: string, input: ChangePasswordInput): Promise<AuthenticatedSession> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { userRoles: { select: { role: true } } },
    });

    if (!user?.isActive || !user.passwordHash || !user.passwordSalt) {
      throw new BadRequestException("Password sign-in is not configured for this account.");
    }

    const valid = await verifyPassword(input.currentPassword, user.passwordSalt, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException("Current password is incorrect.");
    }

    const credentials = await hashPassword(input.newPassword);
    const updated = await this.prisma.$transaction(async (transaction) => {
      const updatedUser = await transaction.user.update({
        where: { id: userId },
        data: {
          passwordHash: credentials.hash,
          passwordSalt: credentials.salt,
          mustChangePassword: false,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
        include: { userRoles: { select: { role: true } } },
      });
      await transaction.auditEvent.create({
        data: {
          actorId: userId,
          actorRole: resolveUserRoles(user)[0] ?? user.systemRole,
          action: "auth.password_changed",
          entityType: "User",
          entityId: userId,
          metadata: { forced: user.mustChangePassword },
        },
      });
      return updatedUser;
    });

    await this.sessions.destroyAll(userId);
    const session = await this.sessions.create(userId);
    return { ...session, user: toAuthUser(updated) };
  }

  async pinLogin(input: PinLoginInput, clientIp = "unknown"): Promise<AuthenticatedSession> {
    const rules: PinRateLimitRule[] = [
      { scope: "global", key: "all", maxAttempts: 300, windowSeconds: 300 },
      { scope: "ip", key: clientIp, maxAttempts: 40, windowSeconds: 300 },
      { scope: "service", key: input.serviceNumber, maxAttempts: 12, windowSeconds: 900 },
    ];
    await this.rateLimits.assertAllowed(rules);

    const user = await this.prisma.user.findUnique({
      where: { serviceNumber: input.serviceNumber },
      include: { userRoles: { select: { role: true } } },
    });
    const roles = user ? resolveUserRoles(user) : [];
    const studentOnly = roles.length > 0 && roles.every((role) => role === "STUDENT");

    if (
      !user ||
      !user.pinHash ||
      !user.pinSalt ||
      !user.isActive ||
      user.accountStatus !== "ACTIVE" ||
      !studentOnly
    ) {
      await verifyDummyPin(this.getPinPepper());
      await this.rateLimits.recordAttempt(rules);
      throw new UnauthorizedException("Service number or PIN is incorrect.");
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      throw new UnauthorizedException("Service number or PIN is incorrect.");
    }

    const valid = await verifyPin(input.pin, user.pinSalt, user.pinHash, this.getPinPepper());
    if (!valid) {
      const updatedFailure = await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: { increment: 1 } },
        select: { failedLoginAttempts: true },
      });
      const lockMs = this.pinLockoutMs(updatedFailure.failedLoginAttempts);
      if (lockMs > 0) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { lockedUntil: new Date(now.getTime() + lockMs) },
        });
      }
      await this.recordAuthFailure(user.id, "STUDENT", "pin");
      await this.rateLimits.recordAttempt(rules);
      throw new UnauthorizedException("Service number or PIN is incorrect.");
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: now },
      include: { userRoles: { select: { role: true } } },
    });
    const session = await this.sessions.create(user.id);
    await this.recordLogin(user.id, "pin", "STUDENT");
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

  private getPinPepper(): string | undefined {
    return this.configService.get<string>("PIN_PEPPER") ?? undefined;
  }

  private pinLockoutMs(attempts: number): number {
    if (attempts >= 12) return 24 * 60 * 60 * 1000;
    if (attempts >= 8) return 60 * 60 * 1000;
    if (attempts >= 5) return 15 * 60 * 1000;
    if (attempts >= 3) return 30 * 1000;
    return 0;
  }

  private async recordLogin(
    userId: string,
    method: "development" | "sso" | "password" | "pin",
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

  private async recordAuthFailure(
    userId: string,
    actorRole: string,
    method: "password" | "pin" = "password",
  ): Promise<void> {
    try {
      await this.prisma.auditEvent.create({
        data: {
          actorId: userId,
          actorRole,
          action: "auth.login_failed",
          entityType: "User",
          entityId: userId,
          metadata: { method },
        },
      });
    } catch (error) {
      this.logger.warn(`Could not write failed login audit event: ${(error as Error).message}`);
    }
  }
}

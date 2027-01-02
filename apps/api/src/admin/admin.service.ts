import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, stat, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import type {
  AccountStatus,
  AdminUserImportInput,
  AdminUserListQuery,
  AuditLog,
  AuditLogQuery,
  AuthUser,
  ChangeAdminUserStatusInput,
  CreateAdminUserInput,
  ReissuePinInput,
  ReplaceAdminUserRolesInput,
  SystemHealth,
  SystemSummary,
  UpdateAdminUserInput,
} from "@enc/contracts";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import { Queue } from "bullmq";
import { createTemporaryPassword, hashPassword } from "../auth/password.js";
import { PinIssuanceService } from "../auth/pin-issuance.service.js";
import { SessionService } from "../auth/session.service.js";
import { resolveUserRoles, toAuthUser } from "../auth/user.mapper.js";
import type { AuthRequest } from "../common/types/auth-request.js";
import { StorageService } from "../files/storage.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RedisService } from "../redis/redis.service.js";

type AdminActor = AuthUser;
type AuditFilter = Prisma.AuditEventWhereInput;
type JsonRecord = Record<string, unknown>;

const securityActions = [
  "ROLE_CHANGED",
  "LOGIN_LOCKED",
  "PASSWORD_RESET",
  "USER_SUSPENDED",
  "user.role_changed",
  "auth.login_failed",
  "user.status_changed",
  "auth.credentials_reset",
  "auth.pin_issued",
  "auth.pin_reissued",
  "auth.pin_handover_acknowledged",
];

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(PinIssuanceService) private readonly pinIssuance: PinIssuanceService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  async listUsers(query: AdminUserListQuery) {
    const where: Prisma.UserWhereInput = {};
    if (query.status) {
      where.accountStatus = query.status;
    }
    if (query.role) {
      where.OR = [{ systemRole: query.role }, { userRoles: { some: { role: query.role } } }];
    }
    if (query.q) {
      const contains = { contains: query.q, mode: "insensitive" as const };
      where.AND = [
        ...((where.AND as Prisma.UserWhereInput[] | undefined) ?? []),
        {
          OR: [{ displayName: contains }, { email: contains }, { serviceNumber: contains }],
        },
      ];
    }
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        include: { userRoles: { select: { role: true } } },
        orderBy: [{ serviceNumber: "asc" }, { displayName: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map(toAuthUser),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async validateImport(input: AdminUserImportInput) {
    const errors: Array<{ row: number; message: string }> = [];
    const seenEmails = new Set<string>();
    const seenServiceNumbers = new Set<string>();
    const emails = input.users.map((user) => user.email);
    const serviceNumbers = input.users.map((user) => user.serviceNumber);
    const [existingEmails, existingServiceNumbers] = await Promise.all([
      this.prisma.user.findMany({
        where: { email: { in: emails } },
        select: { email: true },
      }),
      this.prisma.user.findMany({
        where: { serviceNumber: { in: serviceNumbers } },
        select: { serviceNumber: true },
      }),
    ]);
    const emailSet = new Set(existingEmails.map((user) => user.email.toLowerCase()));
    const serviceSet = new Set(
      existingServiceNumbers.flatMap((user) =>
        user.serviceNumber ? [user.serviceNumber.toUpperCase()] : [],
      ),
    );

    input.users.forEach((user, index) => {
      const row = index + 2;
      const messages: string[] = [];
      const email = user.email.toLowerCase();
      const serviceNumber = user.serviceNumber.toUpperCase();
      if (emailSet.has(email) || seenEmails.has(email)) messages.push("Email already exists.");
      if (serviceSet.has(serviceNumber) || seenServiceNumbers.has(serviceNumber)) {
        messages.push("Service number already exists.");
      }
      if (messages.length) errors.push({ row, message: messages.join(" ") });
      seenEmails.add(email);
      seenServiceNumbers.add(serviceNumber);
    });

    return { valid: errors.length === 0, errors };
  }

  async createUsers(actor: AdminActor, input: AdminUserImportInput, request: AuthRequest) {
    const validation = await this.validateImport(input);
    if (!validation.valid) {
      throw new ConflictException({
        message: "Resolve import validation errors before creating accounts.",
        errors: validation.errors,
      });
    }

    let created: Array<{ user: AuthUser; temporaryPassword?: string; pin?: string }>;
    try {
      created = await this.prisma.$transaction(async (transaction) => {
        const output: Array<{ user: AuthUser; temporaryPassword?: string; pin?: string }> = [];
        for (const data of input.users) {
          const studentOnly = data.roles.every((role) => role === "STUDENT");
          const pinMaterial = studentOnly ? await this.pinIssuance.preparePin() : null;
          const temporaryPassword = studentOnly ? null : createTemporaryPassword();
          const credentials = temporaryPassword ? await hashPassword(temporaryPassword) : null;
          const user = await transaction.user.create({
            data: {
              email: data.email,
              displayName: data.displayName,
              serviceNumber: data.serviceNumber,
              rank: data.rank,
              phone: data.phone ?? null,
              systemRole: data.roles[0],
              userRoles: { create: data.roles.map((role) => ({ role })) },
              passwordHash: credentials?.hash ?? null,
              passwordSalt: credentials?.salt ?? null,
              mustChangePassword: Boolean(temporaryPassword),
              pinHash: pinMaterial?.hash ?? null,
              pinSalt: pinMaterial?.salt ?? null,
              pinIssuedAt: pinMaterial ? new Date() : null,
              pinDeliveryStatus: pinMaterial ? "REVEALED_ONCE" : "NOT_ISSUED",
            },
            include: { userRoles: { select: { role: true } } },
          });
          await this.writeAudit(transaction, actor, "user.created", "User", user.id, request, {
            reason: data.reason ?? null,
            afterState: this.userSnapshot(user),
          });
          let issuanceId: string | undefined;
          if (pinMaterial) {
            const recorded = await this.pinIssuance.recordIssuance(transaction, {
              userId: user.id,
              actorId: actor.id,
              actorRole: actor.systemRole,
              reason: data.reason,
              channel: "IN_PERSON_REVEAL",
            });
            issuanceId = recorded.issuanceId;
          }
          output.push({
            user: toAuthUser(user),
            ...(temporaryPassword ? { temporaryPassword } : {}),
            ...(pinMaterial ? { pin: pinMaterial.pin, issuanceId } : {}),
          });
        }
        return output;
      });
    } catch (error) {
      this.rethrowUniqueConflict(error);
      throw error;
    }

    return { items: created };
  }

  async updateUser(
    actor: AdminActor,
    userId: string,
    input: UpdateAdminUserInput,
    request: AuthRequest,
  ): Promise<AuthUser> {
    const before = await this.findUser(userId);
    try {
      const updated = await this.prisma.$transaction(async (transaction) => {
        const user = await transaction.user.update({
          where: { id: userId },
          data: input,
          include: { userRoles: { select: { role: true } } },
        });
        await this.writeAudit(
          transaction,
          actor,
          "user.profile_updated",
          "User",
          user.id,
          request,
          { beforeState: this.userSnapshot(before), afterState: this.userSnapshot(user) },
        );
        return user;
      });
      return toAuthUser(updated);
    } catch (error) {
      this.rethrowUniqueConflict(error);
      throw error;
    }
  }

  async replaceRoles(
    actor: AdminActor,
    userId: string,
    input: ReplaceAdminUserRolesInput,
    request: AuthRequest,
  ): Promise<AuthUser> {
    if (actor.id === userId) {
      throw new BadRequestException("You cannot modify your own active roles.");
    }

    return this.prisma.$transaction(
      async (transaction) => {
        const target = await this.findUser(userId, transaction);
        const oldRoles = resolveUserRoles(target);
        if (
          !oldRoles.includes("SYSTEM_ADMIN") &&
          input.roles.includes("SYSTEM_ADMIN") &&
          !input.reason?.trim()
        ) {
          throw new BadRequestException("A reason is required when assigning a System Admin role.");
        }
        if (
          target.isActive &&
          oldRoles.includes("SYSTEM_ADMIN") &&
          !input.roles.includes("SYSTEM_ADMIN")
        ) {
          await this.assertAnotherAdminExists(transaction, target.id);
        }
        const user = await transaction.user.update({
          where: { id: target.id },
          data: {
            systemRole: input.roles[0],
            userRoles: {
              deleteMany: {},
              create: input.roles.map((role) => ({ role })),
            },
          },
          include: { userRoles: { select: { role: true } } },
        });
        await this.writeAudit(transaction, actor, "user.role_changed", "User", target.id, request, {
          reason: input.reason ?? null,
          beforeState: oldRoles,
          afterState: input.roles,
        });
        return toAuthUser(user);
      },
      { isolationLevel: "Serializable" },
    );
  }

  async changeStatus(
    actor: AdminActor,
    userId: string,
    input: ChangeAdminUserStatusInput,
    request: AuthRequest,
  ): Promise<AuthUser> {
    if (actor.id === userId && input.status !== "ACTIVE") {
      throw new BadRequestException("You cannot suspend or transfer your own account.");
    }
    const target = await this.findUser(userId);
    const updatedUser = await this.prisma.$transaction(
      async (transaction) => {
        if (
          target.isActive &&
          resolveUserRoles(target).includes("SYSTEM_ADMIN") &&
          input.status !== "ACTIVE"
        ) {
          await this.assertAnotherAdminExists(transaction, target.id);
        }
        const user = await transaction.user.update({
          where: { id: userId },
          data: {
            accountStatus: input.status,
            isActive: input.status === "ACTIVE",
            ...(input.status === "ACTIVE" ? { lockedUntil: null, failedLoginAttempts: 0 } : {}),
          },
          include: { userRoles: { select: { role: true } } },
        });
        await this.writeAudit(transaction, actor, "user.status_changed", "User", userId, request, {
          reason: input.reason,
          beforeState: target.accountStatus,
          afterState: input.status,
        });
        return toAuthUser(user);
      },
      { isolationLevel: "Serializable" },
    );
    if (input.status !== "ACTIVE") {
      await this.sessions.destroyAll(userId);
    }
    return updatedUser;
  }

  async resetCredentials(actor: AdminActor, userId: string, reason: string, request: AuthRequest) {
    const target = await this.findUser(userId);
    await this.sessions.destroyAll(userId);
    const temporaryPassword = createTemporaryPassword();
    const credentials = await hashPassword(temporaryPassword);
    const user = await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.user.update({
        where: { id: userId },
        data: {
          passwordHash: credentials.hash,
          passwordSalt: credentials.salt,
          mustChangePassword: true,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
        include: { userRoles: { select: { role: true } } },
      });
      await this.writeAudit(transaction, actor, "auth.credentials_reset", "User", userId, request, {
        reason,
        beforeState: { credentialsReset: false },
        afterState: { credentialsReset: true },
      });
      return updated;
    });
    return { user: toAuthUser(user), temporaryPassword };
  }

  async reissuePin(
    actor: AdminActor,
    userId: string,
    input: ReissuePinInput,
    request: AuthRequest,
  ) {
    const target = await this.findUser(userId);
    const roles = resolveUserRoles(target);
    if (roles.length === 0 || !roles.every((role) => role === "STUDENT")) {
      throw new BadRequestException("PIN credentials are only available for Student accounts.");
    }

    const maxPerDay = this.config.get<number>("PIN_REISSUE_MAX_PER_DAY") ?? 2;
    const now = new Date();
    const withinCooldown =
      target.pinLastReissuedAt !== null &&
      now.getTime() - target.pinLastReissuedAt.getTime() < 24 * 60 * 60 * 1000;
    if (withinCooldown && target.pinReissueCount >= maxPerDay) {
      throw new ConflictException(
        `PIN reissue limit reached. Wait 24 hours or escalate to System Admin.`,
      );
    }

    await this.sessions.destroyAll(userId);
    const { pin, salt, hash } = await this.pinIssuance.preparePin();
    const user = await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.user.update({
        where: { id: userId },
        data: {
          pinHash: hash,
          pinSalt: salt,
          pinIssuedAt: now,
          pinDeliveryStatus: "REVEALED_ONCE",
          pinReissueCount: withinCooldown ? { increment: 1 } : 1,
          pinLastReissuedAt: now,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
        include: { userRoles: { select: { role: true } } },
      });
      const { issuanceId } = await this.pinIssuance.recordIssuance(transaction, {
        userId,
        actorId: actor.id,
        actorRole: actor.systemRole,
        reason: input.reason,
        identityVerified: true,
        verificationReference: input.verificationReference,
        channel: "IN_PERSON_REVEAL",
      });
      await this.writeAudit(transaction, actor, "auth.pin_reissued", "User", userId, request, {
        reason: input.reason,
        identityVerified: true,
        verificationReference: input.verificationReference,
        pinReissueCount: updated.pinReissueCount,
      });
      return { user: toAuthUser(updated), issuanceId };
    });

    return { ...user, pin };
  }

  async listAuditLogs(query: AuditLogQuery) {
    const where = this.auditWhere(query);
    const [events, total] = await this.prisma.$transaction([
      this.prisma.auditEvent.findMany({
        where,
        include: { actor: { select: { id: true, displayName: true, email: true, rank: true } } },
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.auditEvent.count({ where }),
    ]);
    return {
      items: events.map((event) => this.toAuditLog(event)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async exportAuditLogs(actor: AdminActor, query: AuditLogQuery, request: AuthRequest) {
    const events = await this.prisma.auditEvent.findMany({
      where: this.auditWhere(query),
      include: { actor: { select: { id: true, displayName: true, email: true, rank: true } } },
      orderBy: { createdAt: "desc" },
      take: 10_000,
    });
    await this.prisma.$transaction((transaction) =>
      this.writeAudit(transaction, actor, "audit.exported", "AuditEvent", "filtered", request, {
        reason: "Filtered audit logs exported",
        recordCount: events.length,
      }),
    );
    const rows = [
      ["Timestamp GMT", "Actor", "Actor role", "Action", "Target type", "Target ID", "Summary"],
      ...events.map((event) => {
        const item = this.toAuditLog(event);
        return [
          item.timestamp,
          item.actor.displayName ?? "",
          item.actor.role ?? "",
          item.action,
          item.targetType,
          item.targetId,
          item.summary,
        ];
      }),
    ];
    return { csv: rows.map((row) => row.map(csvCell).join(",")).join("\r\n") };
  }

  async getSystemSummary(canReadAuditLogs: boolean): Promise<SystemSummary> {
    const now = new Date();
    const activeWhere: Prisma.UserWhereInput = { isActive: true, accountStatus: "ACTIVE" };
    const [
      activeCount,
      candidateCount,
      suspendedOrLocked,
      backup,
      recent,
      services,
      failedJobs24h,
    ] = await Promise.all([
      this.prisma.user.count({ where: activeWhere }),
      this.prisma.user.count({
        where: {
          ...activeWhere,
          OR: [{ systemRole: "STUDENT" }, { userRoles: { some: { role: "STUDENT" } } }],
        },
      }),
      this.prisma.user.count({
        where: {
          OR: [{ accountStatus: { not: "ACTIVE" } }, { lockedUntil: { gt: now } }],
        },
      }),
      this.prisma.systemBackup.findFirst({
        orderBy: { createdAt: "desc" },
        select: { createdAt: true, status: true },
      }),
      canReadAuditLogs
        ? this.prisma.auditEvent.findMany({
            where: { action: { in: securityActions } },
            include: {
              actor: { select: { id: true, displayName: true, email: true, rank: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 8,
          })
        : Promise.resolve([]),
      this.getServices(),
      this.getFailedJobs24h(),
    ]);
    return {
      activeUsers: {
        total: activeCount,
        candidates: candidateCount,
        staff: activeCount - candidateCount,
      },
      suspendedOrLocked,
      failedJobs24h,
      lastBackup: backup
        ? {
            createdAt: backup.createdAt.toISOString(),
            status: backup.status as "RUNNING" | "SUCCEEDED" | "FAILED",
          }
        : null,
      recentEvents: recent.map((event) => this.toAuditLog(event)),
      services,
    };
  }

  async getSystemHealth(): Promise<SystemHealth> {
    const [services, failedJobs24h, backups] = await Promise.all([
      this.getServices(),
      this.getFailedJobs24h(),
      this.prisma.systemBackup.findMany({
        include: { triggeredBy: { select: { displayName: true } } },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);
    return {
      services,
      failedJobs24h,
      backupHistory: backups.map((backup) => ({
        id: backup.id,
        triggeredBy: backup.triggeredBy.displayName,
        sizeBytes: backup.sizeBytes === null ? null : Number(backup.sizeBytes),
        status: backup.status as "RUNNING" | "SUCCEEDED" | "FAILED",
        createdAt: backup.createdAt.toISOString(),
      })),
    };
  }

  async triggerBackup(actor: AdminActor, request: AuthRequest) {
    const id = randomUUID();
    const directory = resolve(this.config.get<string>("SYSTEM_BACKUP_DIR") ?? "backups");
    const fileName = `${new Date().toISOString().replace(/[:.]/g, "-")}-${id}.dump`;
    const filePath = resolve(directory, fileName);
    await this.prisma.$transaction(async (transaction) => {
      await transaction.systemBackup.create({
        data: { id, triggeredById: actor.id, fileName, status: "RUNNING" },
      });
      await this.writeAudit(
        transaction,
        actor,
        "system.backup_triggered",
        "SystemBackup",
        id,
        request,
        {},
      );
    });

    try {
      const connectionString = this.config.get<string>("DATABASE_URL");
      if (!connectionString) {
        throw new ServiceUnavailableException("DATABASE_URL is not configured for backups.");
      }
      await mkdir(directory, { recursive: true });
      await this.runPgDump(connectionString, filePath);
      const fileInfo = await stat(filePath);
      const backup = await this.prisma.systemBackup.update({
        where: { id },
        data: { status: "SUCCEEDED", sizeBytes: BigInt(fileInfo.size) },
      });
      return {
        id: backup.id,
        triggeredBy: actor.displayName,
        sizeBytes: fileInfo.size,
        status: "SUCCEEDED" as const,
        createdAt: backup.createdAt.toISOString(),
      };
    } catch (error) {
      try {
        await unlink(filePath);
      } catch {
        // The backup file may not have been created.
      }
      await this.prisma.systemBackup.update({
        where: { id },
        data: {
          status: "FAILED",
          failure: error instanceof Error ? error.message.slice(0, 1000) : "Backup failed.",
        },
      });
      throw error;
    }
  }

  private async runPgDump(connectionString: string, filePath: string): Promise<void> {
    const parsed = new URL(connectionString);
    const executable = this.config.get<string>("PG_DUMP_PATH") ?? "pg_dump";
    const child = spawn(
      executable,
      ["--format=custom", "--no-owner", "--no-privileges", "--file", filePath],
      {
        env: {
          ...process.env,
          PGHOST: parsed.hostname,
          PGPORT: parsed.port || "5432",
          PGUSER: decodeURIComponent(parsed.username),
          PGPASSWORD: decodeURIComponent(parsed.password),
          PGDATABASE: decodeURIComponent(parsed.pathname.slice(1)),
        },
        shell: false,
        windowsHide: true,
      },
    );
    let stderr = "";
    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < 4000) stderr += chunk.toString();
    });
    await new Promise<void>((resolvePromise, rejectPromise) => {
      child.once("error", rejectPromise);
      child.once("close", (code) => {
        if (code === 0) resolvePromise();
        else
          rejectPromise(
            new ServiceUnavailableException(stderr.trim() || `pg_dump exited with status ${code}.`),
          );
      });
    });
  }

  private async getServices(): Promise<SystemHealth["services"]> {
    const database = this.measure("PostgreSQL", async () => {
      const rows = await this.prisma.$queryRaw<Array<{ uptimeSeconds: number }>>`
        SELECT EXTRACT(EPOCH FROM (now() - pg_postmaster_start_time()))::int AS "uptimeSeconds"
      `;
      return rows[0]?.uptimeSeconds ?? null;
    });
    const redis = this.measure("Redis", async () => {
      if (this.redis.status === "wait") await this.redis.connect();
      await this.redis.ping();
      const info = await this.redis.info("server");
      const match = info.match(/(?:^|\r\n)uptime_in_seconds:(\d+)/);
      return match ? Number(match[1]) : null;
    });
    const storage = this.measure("File Storage", async () => {
      await this.storage.checkHealth();
      return null;
    });
    const syncQueue: SystemHealth["services"][number] = {
      name: "Offline Sync Queue",
      status: "UNAVAILABLE",
      latencyMs: null,
      uptimeSeconds: null,
      detail: "Offline sync is not configured in this deployment.",
    };
    return Promise.all([database, redis, storage]).then(
      ([dbResult, redisResult, storageResult]) => [dbResult, redisResult, storageResult, syncQueue],
    );
  }

  private async measure(
    name: string,
    check: () => Promise<number | null>,
  ): Promise<SystemHealth["services"][number]> {
    const started = Date.now();
    try {
      const uptimeSeconds = await check();
      return {
        name,
        status: "ONLINE",
        latencyMs: Date.now() - started,
        uptimeSeconds,
        detail: null,
      };
    } catch (error) {
      this.logger.warn(`${name} health check failed: ${(error as Error).message}`);
      return {
        name,
        status: "OFFLINE",
        latencyMs: Date.now() - started,
        uptimeSeconds: null,
        detail: error instanceof Error ? error.message : "Health check failed.",
      };
    }
  }

  private async getFailedJobs24h(): Promise<number | null> {
    const queue = new Queue("notifications", {
      connection: {
        host: this.config.get<string>("REDIS_HOST") ?? "localhost",
        port: this.config.get<number>("REDIS_PORT") ?? 6379,
        maxRetriesPerRequest: null,
      },
    });
    try {
      const jobs = await queue.getJobs(["failed"], 0, 499);
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      return jobs.filter((job) => (job.finishedOn ?? 0) >= cutoff).length;
    } catch (error) {
      this.logger.warn(`Could not read failed job count: ${(error as Error).message}`);
      return null;
    } finally {
      await queue.close();
    }
  }

  private auditWhere(query: AuditLogQuery): AuditFilter {
    const and: Prisma.AuditEventWhereInput[] = [];
    if (query.from || query.to) {
      and.push({
        createdAt: {
          ...(query.from ? { gte: new Date(query.from) } : {}),
          ...(query.to ? { lte: new Date(query.to) } : {}),
        },
      });
    }
    if (query.actor) {
      and.push({
        actor: {
          is: {
            OR: [
              { email: { contains: query.actor, mode: "insensitive" } },
              { displayName: { contains: query.actor, mode: "insensitive" } },
            ],
          },
        },
      });
    }
    if (query.action?.length) and.push({ action: { in: query.action } });
    if (query.targetId) and.push({ entityId: { contains: query.targetId, mode: "insensitive" } });
    return and.length ? { AND: and } : {};
  }

  private toAuditLog(event: {
    id: string;
    createdAt: Date;
    actorId: string | null;
    actorRole: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Prisma.JsonValue | null;
    actor: { id: string; displayName: string; email: string; rank: string | null } | null;
  }): AuditLog {
    const metadata = isRecord(event.metadata) ? event.metadata : {};
    return {
      id: event.id,
      timestamp: event.createdAt.toISOString(),
      actor: {
        id: event.actor?.id ?? event.actorId,
        displayName: event.actor?.displayName ?? null,
        email: event.actor?.email ?? null,
        rank: event.actor?.rank ?? null,
        role: event.actorRole,
      },
      action: event.action,
      targetType: event.entityType,
      targetId: event.entityId,
      summary:
        (typeof metadata.summary === "string" && metadata.summary) ||
        (typeof metadata.reason === "string" && metadata.reason) ||
        `${event.action} ${event.entityType}`,
      ipAddress: typeof metadata.ipAddress === "string" ? metadata.ipAddress : null,
      userAgent: typeof metadata.userAgent === "string" ? metadata.userAgent : null,
      reason: typeof metadata.reason === "string" ? metadata.reason : null,
      beforeState: metadata.beforeState ?? null,
      afterState: metadata.afterState ?? null,
    };
  }

  private async writeAudit(
    transaction: Prisma.TransactionClient,
    actor: AdminActor,
    action: string,
    entityType: string,
    entityId: string,
    request: AuthRequest,
    metadata: JsonRecord,
  ) {
    await transaction.auditEvent.create({
      data: {
        actorId: actor.id,
        actorRole: actor.roles[0] ?? actor.systemRole,
        action,
        entityType,
        entityId,
        metadata: {
          ...metadata,
          ipAddress: request.ip ?? null,
          userAgent: request.headers["user-agent"] ?? null,
        } as Prisma.InputJsonValue,
      },
    });
  }

  private async findUser(userId: string, transaction?: Prisma.TransactionClient) {
    const user = await (transaction ?? this.prisma).user.findUnique({
      where: { id: userId },
      include: { userRoles: { select: { role: true } } },
    });
    if (!user) throw new NotFoundException("User not found.");
    return user;
  }

  private async assertAnotherAdminExists(
    transaction: Prisma.TransactionClient,
    excludedId: string,
  ) {
    const count = await transaction.user.count({
      where: {
        id: { not: excludedId },
        isActive: true,
        accountStatus: "ACTIVE",
        OR: [
          { systemRole: { in: ["ADMIN", "SYSTEM_ADMIN"] } },
          { userRoles: { some: { role: { in: ["ADMIN", "SYSTEM_ADMIN"] } } } },
        ],
      },
    });
    if (count < 1) {
      throw new BadRequestException(
        "You cannot remove or suspend the last active system administrator.",
      );
    }
  }

  private userSnapshot(user: {
    serviceNumber: string | null;
    rank: string | null;
    displayName: string;
    email: string;
    phone: string | null;
    accountStatus: AccountStatus;
    userRoles?: Array<{ role: string }>;
  }) {
    return {
      serviceNumber: user.serviceNumber,
      rank: user.rank,
      displayName: user.displayName,
      email: user.email,
      phone: user.phone,
      status: user.accountStatus,
      roles: user.userRoles?.map((role) => role.role) ?? [],
    };
  }

  private rethrowUniqueConflict(error: unknown): void {
    if (isRecord(error) && error.code === "P2002") {
      throw new ConflictException("Email or service number is already assigned.");
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

import {
  type AuthUser,
  normalizeSystemRole,
  type SystemRole,
  type UserList,
  type UserListQuery,
} from "@enc/contracts";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { resolveUserRoles, toAuthUser } from "../auth/user.mapper.js";
import { writeAuditEvent } from "../common/audit-event.js";
import { PrismaService } from "../prisma/prisma.service.js";

@Injectable()
export class UsersService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(query: UserListQuery): Promise<UserList> {
    const where: Prisma.UserWhereInput = {};

    if (query.role) {
      where.OR = [{ systemRole: query.role }, { userRoles: { some: { role: query.role } } }];
    }

    if (query.q) {
      const q = { contains: query.q, mode: "insensitive" as const };
      const search = [{ email: q }, { displayName: q }];
      where.AND = [...((where.AND as Prisma.UserWhereInput[] | undefined) ?? []), { OR: search }];
    }

    let users: any[];
    let total: number;
    try {
      [users, total] = await this.prisma.$transaction([
        this.prisma.user.findMany({
          where,
          include: { userRoles: { select: { role: true } } },
          orderBy: [{ systemRole: "asc" }, { displayName: "asc" }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
        this.prisma.user.count({ where }),
      ]);
    } catch {
      const legacyWhere: Prisma.UserWhereInput = {
        ...(query.role ? { systemRole: query.role } : {}),
        ...(query.q
          ? {
              OR: [
                { email: { contains: query.q, mode: "insensitive" } },
                { displayName: { contains: query.q, mode: "insensitive" } },
              ],
            }
          : {}),
      };
      [users, total] = await this.prisma.$transaction([
        this.prisma.user.findMany({
          where: legacyWhere,
          orderBy: [{ systemRole: "asc" }, { displayName: "asc" }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
        this.prisma.user.count({ where: legacyWhere }),
      ]);
    }

    return {
      items: users.map(toAuthUser),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async updateRole(actor: AuthUser, userId: string, role: SystemRole): Promise<AuthUser> {
    try {
      return await this.prisma.$transaction(
        async (transaction) => {
          const target = await this.findUser(userId, transaction);
          const targetRoles = resolveUserRoles(target);
          if (actor.id === target.id) {
            throw new BadRequestException("You cannot modify your own active roles.");
          }
          const targetIsAdmin =
            targetRoles.includes("SYSTEM_ADMIN") || target.systemRole === "ADMIN";
          const nextIsAdmin = role === "ADMIN" || normalizeSystemRole(role) === "SYSTEM_ADMIN";

          if (targetIsAdmin && target.isActive && !nextIsAdmin) {
            await this.assertAnotherAdminExists(
              transaction,
              "You cannot remove the last system administrator.",
            );
          }
          const rolesToSet =
            role === "ADMIN" ? (["ADMIN", "SYSTEM_ADMIN"] as SystemRole[]) : [role];
          const user = await transaction.user.update({
            where: { id: target.id },
            data: {
              systemRole: role,
              userRoles: { deleteMany: {}, create: rolesToSet.map((r) => ({ role: r })) },
            },
            include: { userRoles: { select: { role: true } } },
          });

          await writeAuditEvent(transaction, actor, "user.role_changed", "User", user.id, {
            from: targetRoles,
            to: resolveUserRoles(user),
            primaryRole: role,
          });

          return toAuthUser(user);
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      this.rethrowSerializationConflict(error);
      throw error;
    }
  }

  async updateStatus(actor: AuthUser, userId: string, isActive: boolean): Promise<AuthUser> {
    try {
      return await this.prisma.$transaction(
        async (transaction) => {
          const target = await this.findUser(userId, transaction);

          if (target.id === actor.id) {
            throw new BadRequestException("You cannot modify your own account status.");
          }

          const targetRoles = resolveUserRoles(target);
          const targetIsAdmin =
            targetRoles.includes("SYSTEM_ADMIN") || target.systemRole === "ADMIN";
          if (!isActive && targetIsAdmin && target.isActive) {
            await this.assertAnotherAdminExists(
              transaction,
              "You cannot deactivate the last system administrator.",
            );
          }

          const user = await transaction.user.update({
            where: { id: target.id },
            data: { isActive, accountStatus: isActive ? "ACTIVE" : "SUSPENDED" },
            include: { userRoles: { select: { role: true } } },
          });

          await writeAuditEvent(transaction, actor, "user.status_changed", "User", user.id, {
            isActive,
          });

          return toAuthUser(user);
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      this.rethrowSerializationConflict(error);
      throw error;
    }
  }

  private async findUser(userId: string, transaction: Prisma.TransactionClient) {
    const user = await transaction.user.findUnique({
      where: { id: userId },
      include: { userRoles: { select: { role: true } } },
    });

    if (!user) {
      throw new NotFoundException("User not found.");
    }

    return user;
  }

  private async assertAnotherAdminExists(
    transaction: Prisma.TransactionClient,
    message: string,
  ): Promise<void> {
    const activeAdminCount = await transaction.user.count({
      where: {
        isActive: true,
        OR: [
          { systemRole: { in: ["ADMIN", "SYSTEM_ADMIN"] } },
          { userRoles: { some: { role: { in: ["ADMIN", "SYSTEM_ADMIN"] } } } },
        ],
      },
    });

    if (activeAdminCount <= 1) {
      throw new BadRequestException(message);
    }
  }

  private rethrowSerializationConflict(error: unknown): void {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      throw new ConflictException(
        "Administrator records changed concurrently. Refresh and retry the operation.",
      );
    }
  }
}

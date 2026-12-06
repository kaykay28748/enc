import { normalizeSystemRole, type AuthUser, type SystemRole, type UserList, type UserListQuery } from "@enc/contracts";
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
      where.systemRole = query.role;
    }

    if (query.q) {
      where.OR = [
        { email: { contains: query.q, mode: "insensitive" } },
        { displayName: { contains: query.q, mode: "insensitive" } },
      ];
    }

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: [{ systemRole: "asc" }, { displayName: "asc" }],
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

  async updateRole(actor: AuthUser, userId: string, role: SystemRole): Promise<AuthUser> {
    try {
      return await this.prisma.$transaction(
        async (transaction) => {
          const target = await this.findUser(userId, transaction);

          if (target.systemRole === "ADMIN" && target.isActive && role !== "ADMIN") {
            await this.assertAnotherAdminExists(
              transaction,
              "You cannot remove the last administrator.",
            );
          }

          const user = await transaction.user.update({
            where: { id: target.id },
            data: { systemRole: role },
          });

          await writeAuditEvent(transaction, actor.id, "user.role_changed", "User", user.id, {
            from: target.systemRole,
            to: role,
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

          if (target.id === actor.id && !isActive) {
            throw new BadRequestException("You cannot deactivate your own account.");
          }

          if (!isActive && target.systemRole === "ADMIN" && target.isActive) {
            await this.assertAnotherAdminExists(
              transaction,
              "You cannot deactivate the last administrator.",
            );
          }

          const user = await transaction.user.update({
            where: { id: target.id },
            data: { isActive },
          });

          await writeAuditEvent(transaction, actor.id, "user.status_changed", "User", user.id, {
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
        systemRole: "ADMIN",
        isActive: true,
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

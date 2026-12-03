import type { AuthUser, SystemRole, UserList, UserListQuery } from "@enc/contracts";
import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { toAuthUser } from "../auth/user.mapper.js";
import { PrismaService } from "../prisma/prisma.service.js";

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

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
    const target = await this.findUser(userId);

    if (target.systemRole === "ADMIN" && target.isActive && role !== "ADMIN") {
      await this.assertAnotherAdminExists("You cannot remove the last administrator.");
    }

    const user = await this.prisma.user.update({
      where: { id: target.id },
      data: { systemRole: role },
    });

    await this.recordAudit(actor.id, "user.role_changed", user.id, {
      from: target.systemRole,
      to: role,
    });

    return toAuthUser(user);
  }

  async updateStatus(actor: AuthUser, userId: string, isActive: boolean): Promise<AuthUser> {
    const target = await this.findUser(userId);

    if (target.id === actor.id && !isActive) {
      throw new BadRequestException("You cannot deactivate your own account.");
    }

    if (!isActive && target.systemRole === "ADMIN" && target.isActive) {
      await this.assertAnotherAdminExists("You cannot deactivate the last administrator.");
    }

    const user = await this.prisma.user.update({
      where: { id: target.id },
      data: { isActive },
    });

    await this.recordAudit(actor.id, "user.status_changed", user.id, {
      isActive,
    });

    return toAuthUser(user);
  }

  private async findUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException("User not found.");
    }

    return user;
  }

  private async assertAnotherAdminExists(message: string): Promise<void> {
    const activeAdminCount = await this.prisma.user.count({
      where: {
        systemRole: "ADMIN",
        isActive: true,
      },
    });

    if (activeAdminCount <= 1) {
      throw new BadRequestException(message);
    }
  }

  private async recordAudit(
    actorId: string,
    action: string,
    entityId: string,
    metadata: Prisma.InputJsonValue,
  ): Promise<void> {
    try {
      await this.prisma.auditEvent.create({
        data: {
          actorId,
          action,
          entityType: "User",
          entityId,
          metadata,
        },
      });
    } catch (error) {
      this.logger.warn(`Could not write audit event: ${(error as Error).message}`);
    }
  }
}

import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import { generatePin, hashPin } from "./password.js";

export interface PinIssueParams {
  userId: string;
  actorId: string;
  actorRole?: string;
  reason?: string;
  channel?: string;
  identityVerified?: boolean;
  verificationReference?: string;
}

@Injectable()
export class PinIssuanceService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly configService: ConfigService,
  ) {}

  async preparePin(): Promise<{ pin: string; salt: string; hash: string }> {
    const pin = generatePin();
    const { salt, hash } = await hashPin(pin, this.getPepper());
    return { pin, salt, hash };
  }

  async recordIssuance(
    tx: Prisma.TransactionClient,
    params: PinIssueParams,
  ): Promise<{ issuanceId: string }> {
    const issuance = await tx.credentialIssuance.create({
      data: {
        userId: params.userId,
        actorId: params.actorId,
        kind: "PIN_ISSUED",
        channel: params.channel ?? "IN_PERSON_REVEAL",
        identityVerified: params.identityVerified ?? false,
        verificationReference: params.verificationReference ?? null,
        reason: params.reason ?? null,
      },
      select: { id: true },
    });
    await tx.auditEvent.create({
      data: {
        actorId: params.actorId,
        actorRole: params.actorRole ?? "SYSTEM_ADMIN",
        action: "auth.pin_issued",
        entityType: "User",
        entityId: params.userId,
        metadata: {
          channel: params.channel ?? "IN_PERSON_REVEAL",
          identityVerified: params.identityVerified ?? false,
        },
      },
    });
    return { issuanceId: issuance.id };
  }

  async issuePin(params: PinIssueParams): Promise<{ pin: string; issuanceId: string }> {
    const { pin, salt, hash } = await this.preparePin();
    const issuanceId = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: params.userId },
        data: {
          pinHash: hash,
          pinSalt: salt,
          pinIssuedAt: new Date(),
          pinDeliveryStatus: "REVEALED_ONCE",
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });
      const { issuanceId } = await this.recordIssuance(tx, params);
      return issuanceId;
    });
    return { pin, issuanceId };
  }

  async acknowledgeIssuance(
    issuanceId: string,
    actorId: string,
    actorRole = "SYSTEM_ADMIN",
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const issuance = await tx.credentialIssuance.update({
        where: { id: issuanceId },
        data: { acknowledgedAt: new Date() },
      });
      await tx.user.update({
        where: { id: issuance.userId },
        data: { pinDeliveryStatus: "ACKNOWLEDGED" },
      });
      await tx.auditEvent.create({
        data: {
          actorId,
          actorRole,
          action: "auth.pin_handover_acknowledged",
          entityType: "CredentialIssuance",
          entityId: issuanceId,
          metadata: {},
        },
      });
    });
  }

  private getPepper(): string | undefined {
    return this.configService.get<string>("PIN_PEPPER") ?? undefined;
  }
}

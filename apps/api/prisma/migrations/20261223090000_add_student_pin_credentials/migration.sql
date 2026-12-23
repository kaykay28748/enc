ALTER TABLE "User"
  ADD COLUMN "pinHash" TEXT,
  ADD COLUMN "pinSalt" TEXT,
  ADD COLUMN "pinIssuedAt" TIMESTAMP(3),
  ADD COLUMN "pinReissueCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "pinLastReissuedAt" TIMESTAMP(3),
  ADD COLUMN "pinDeliveryStatus" TEXT NOT NULL DEFAULT 'NOT_ISSUED';

CREATE TABLE "CredentialIssuance" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "actorId" UUID NOT NULL,
  "kind" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "identityVerified" BOOLEAN NOT NULL DEFAULT false,
  "verificationReference" TEXT,
  "reason" TEXT,
  "acknowledgedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CredentialIssuance_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CredentialIssuance_userId_createdAt_idx" ON "CredentialIssuance"("userId", "createdAt");
CREATE INDEX "CredentialIssuance_actorId_createdAt_idx" ON "CredentialIssuance"("actorId", "createdAt");

ALTER TABLE "CredentialIssuance" ADD CONSTRAINT "CredentialIssuance_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CredentialIssuance" ADD CONSTRAINT "CredentialIssuance_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

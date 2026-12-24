CREATE TABLE "LocalAccount" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "kind" "PrincipalKind" NOT NULL DEFAULT 'HUMAN',
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LocalAccount_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LocalAccount_email_key" ON "LocalAccount"("email");

CREATE TABLE "AuthSession" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMP(3),
  CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AuthSession_tokenHash_key" ON "AuthSession"("tokenHash");
CREATE INDEX "AuthSession_accountId_expiresAt_idx" ON "AuthSession"("accountId", "expiresAt");
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");
ALTER TABLE "AuthSession" ADD CONSTRAINT "AuthSession_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LocalAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ExternalIdentity" ADD COLUMN "accountId" TEXT;
CREATE UNIQUE INDEX "ExternalIdentity_accountId_key" ON "ExternalIdentity"("accountId");
ALTER TABLE "ExternalIdentity" ADD CONSTRAINT "ExternalIdentity_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LocalAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

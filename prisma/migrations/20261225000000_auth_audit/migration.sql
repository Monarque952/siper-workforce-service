ALTER TYPE "AuditOutcome" ADD VALUE IF NOT EXISTS 'FAILED';

CREATE TABLE "AuthAuditEvent" (
  "id" TEXT NOT NULL,
  "accountId" TEXT,
  "action" TEXT NOT NULL,
  "outcome" "AuditOutcome" NOT NULL DEFAULT 'SUCCEEDED',
  "correlationId" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuthAuditEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuthAuditEvent_accountId_createdAt_idx" ON "AuthAuditEvent"("accountId", "createdAt");
CREATE INDEX "AuthAuditEvent_action_createdAt_idx" ON "AuthAuditEvent"("action", "createdAt");
ALTER TABLE "AuthAuditEvent" ADD CONSTRAINT "AuthAuditEvent_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LocalAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

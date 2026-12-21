CREATE TYPE "BulkJobKind" AS ENUM ('IMPORT', 'EXPORT');
CREATE TYPE "BulkJobStatus" AS ENUM ('DRAFT', 'PREVIEWED', 'QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');
CREATE TYPE "WebhookSubscriptionStatus" AS ENUM ('ACTIVE', 'PAUSED', 'REVOKED');
CREATE TYPE "WebhookDeliveryStatus" AS ENUM ('PENDING', 'DELIVERED', 'FAILED', 'EXHAUSTED');
CREATE TYPE "ComplianceRequestKind" AS ENUM ('ACCESS', 'EXPORT', 'ANONYMIZE', 'DELETE');
CREATE TYPE "ComplianceRequestStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'COMPLETED', 'REJECTED');
CREATE TYPE "LegalHoldStatus" AS ENUM ('ACTIVE', 'RELEASED');
CREATE TYPE "RetentionPolicyStatus" AS ENUM ('DRAFT', 'ACTIVE', 'RETIRED');

CREATE TABLE "BulkJob" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "kind" "BulkJobKind" NOT NULL,
  "resourceType" TEXT NOT NULL,
  "status" "BulkJobStatus" NOT NULL DEFAULT 'DRAFT',
  "inputObjectKey" TEXT,
  "outputObjectKey" TEXT,
  "rollbackReference" TEXT,
  "rowCount" INTEGER NOT NULL DEFAULT 0,
  "processedCount" INTEGER NOT NULL DEFAULT 0,
  "errorCount" INTEGER NOT NULL DEFAULT 0,
  "errorSummary" JSONB,
  "requestedByMembershipId" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BulkJob_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BulkJob_organizationId_id_key" ON "BulkJob"("organizationId", "id");
CREATE INDEX "BulkJob_org_kind_status_created_id_idx" ON "BulkJob"("organizationId", "kind", "status", "createdAt", "id");
ALTER TABLE "BulkJob" ADD CONSTRAINT "BulkJob_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "BulkJobError" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "jobId" TEXT NOT NULL,
  "rowNumber" INTEGER NOT NULL,
  "field" TEXT,
  "code" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "rawValue" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BulkJobError_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BulkJobError_organizationId_id_key" ON "BulkJobError"("organizationId", "id");
CREATE UNIQUE INDEX "BulkJobError_org_job_row_field_code_key" ON "BulkJobError"("organizationId", "jobId", "rowNumber", "field", "code");
CREATE INDEX "BulkJobError_org_job_row_id_idx" ON "BulkJobError"("organizationId", "jobId", "rowNumber", "id");
ALTER TABLE "BulkJobError" ADD CONSTRAINT "BulkJobError_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BulkJobError" ADD CONSTRAINT "BulkJobError_job_fkey" FOREIGN KEY ("organizationId", "jobId") REFERENCES "BulkJob"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "WebhookSubscription" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "endpointUrl" TEXT NOT NULL,
  "eventTypes" TEXT[] NOT NULL,
  "signingKeyReference" TEXT NOT NULL,
  "status" "WebhookSubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WebhookSubscription_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WebhookSubscription_organizationId_id_key" ON "WebhookSubscription"("organizationId", "id");
CREATE UNIQUE INDEX "WebhookSubscription_org_endpoint_key" ON "WebhookSubscription"("organizationId", "endpointUrl");
CREATE INDEX "WebhookSubscription_org_status_id_idx" ON "WebhookSubscription"("organizationId", "status", "id");
ALTER TABLE "WebhookSubscription" ADD CONSTRAINT "WebhookSubscription_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "WebhookDelivery" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "subscriptionId" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "payloadSha256" TEXT NOT NULL,
  "signature" TEXT,
  "status" "WebhookDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastError" TEXT,
  "deliveredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WebhookDelivery_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WebhookDelivery_organizationId_id_key" ON "WebhookDelivery"("organizationId", "id");
CREATE UNIQUE INDEX "WebhookDelivery_org_subscription_event_key" ON "WebhookDelivery"("organizationId", "subscriptionId", "eventId");
CREATE INDEX "WebhookDelivery_org_status_next_id_idx" ON "WebhookDelivery"("organizationId", "status", "nextAttemptAt", "id");
ALTER TABLE "WebhookDelivery" ADD CONSTRAINT "WebhookDelivery_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WebhookDelivery" ADD CONSTRAINT "WebhookDelivery_subscription_fkey" FOREIGN KEY ("organizationId", "subscriptionId") REFERENCES "WebhookSubscription"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "RetentionPolicy" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "resourceType" TEXT NOT NULL,
  "retentionDays" INTEGER,
  "legalBasis" TEXT NOT NULL,
  "status" "RetentionPolicyStatus" NOT NULL DEFAULT 'DRAFT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RetentionPolicy_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RetentionPolicy_organizationId_id_key" ON "RetentionPolicy"("organizationId", "id");
CREATE UNIQUE INDEX "RetentionPolicy_org_resource_key" ON "RetentionPolicy"("organizationId", "resourceType");
CREATE INDEX "RetentionPolicy_org_status_resource_idx" ON "RetentionPolicy"("organizationId", "status", "resourceType");
ALTER TABLE "RetentionPolicy" ADD CONSTRAINT "RetentionPolicy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "LegalHold" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "scope" JSONB NOT NULL,
  "status" "LegalHoldStatus" NOT NULL DEFAULT 'ACTIVE',
  "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "releasedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LegalHold_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LegalHold_organizationId_id_key" ON "LegalHold"("organizationId", "id");
CREATE UNIQUE INDEX "LegalHold_org_name_key" ON "LegalHold"("organizationId", "name");
CREATE INDEX "LegalHold_org_status_starts_id_idx" ON "LegalHold"("organizationId", "status", "startsAt", "id");
ALTER TABLE "LegalHold" ADD CONSTRAINT "LegalHold_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ComplianceRequest" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "employeeId" TEXT,
  "subjectReference" TEXT NOT NULL,
  "kind" "ComplianceRequestKind" NOT NULL,
  "status" "ComplianceRequestStatus" NOT NULL DEFAULT 'OPEN',
  "reason" TEXT,
  "completionReference" TEXT,
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ComplianceRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ComplianceRequest_organizationId_id_key" ON "ComplianceRequest"("organizationId", "id");
CREATE INDEX "ComplianceRequest_org_kind_status_requested_id_idx" ON "ComplianceRequest"("organizationId", "kind", "status", "requestedAt", "id");
CREATE INDEX "ComplianceRequest_org_employee_requested_id_idx" ON "ComplianceRequest"("organizationId", "employeeId", "requestedAt", "id");
ALTER TABLE "ComplianceRequest" ADD CONSTRAINT "ComplianceRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ComplianceRequest" ADD CONSTRAINT "ComplianceRequest_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

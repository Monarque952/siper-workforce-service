CREATE TYPE "WorkflowDefinitionStatus" AS ENUM ('DRAFT', 'ACTIVE', 'RETIRED');
CREATE TYPE "WorkflowInstanceStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'APPROVED', 'REJECTED', 'CANCELLED');
CREATE TYPE "WorkflowTaskStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP');
CREATE TYPE "NotificationStatus" AS ENUM ('UNREAD', 'READ', 'DISMISSED');

CREATE TABLE "WorkflowDefinition" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "resourceType" TEXT NOT NULL,
  "steps" JSONB NOT NULL,
  "status" "WorkflowDefinitionStatus" NOT NULL DEFAULT 'DRAFT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkflowDefinition_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkflowDefinition_organizationId_id_key" ON "WorkflowDefinition"("organizationId", "id");
CREATE UNIQUE INDEX "WorkflowDefinition_org_key_key" ON "WorkflowDefinition"("organizationId", "key");
CREATE INDEX "WorkflowDefinition_org_resource_status_id_idx" ON "WorkflowDefinition"("organizationId", "resourceType", "status", "id");
ALTER TABLE "WorkflowDefinition" ADD CONSTRAINT "WorkflowDefinition_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "WorkflowInstance" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "definitionId" TEXT NOT NULL,
  "resourceType" TEXT NOT NULL,
  "resourceId" TEXT NOT NULL,
  "subjectReference" TEXT NOT NULL,
  "status" "WorkflowInstanceStatus" NOT NULL DEFAULT 'PENDING',
  "requestedByMembershipId" TEXT NOT NULL,
  "dueAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkflowInstance_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkflowInstance_organizationId_id_key" ON "WorkflowInstance"("organizationId", "id");
CREATE INDEX "WorkflowInstance_org_status_created_id_idx" ON "WorkflowInstance"("organizationId", "status", "createdAt", "id");
CREATE INDEX "WorkflowInstance_org_resource_id_idx" ON "WorkflowInstance"("organizationId", "resourceType", "resourceId", "id");
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_definition_fkey" FOREIGN KEY ("organizationId", "definitionId") REFERENCES "WorkflowDefinition"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_requester_fkey" FOREIGN KEY ("organizationId", "requestedByMembershipId") REFERENCES "Membership"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "WorkflowTask" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "instanceId" TEXT NOT NULL,
  "stepKey" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "assigneeMembershipId" TEXT NOT NULL,
  "delegatedFromMembershipId" TEXT,
  "status" "WorkflowTaskStatus" NOT NULL DEFAULT 'PENDING',
  "comment" TEXT,
  "dueAt" TIMESTAMP(3),
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkflowTask_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkflowTask_organizationId_id_key" ON "WorkflowTask"("organizationId", "id");
CREATE UNIQUE INDEX "WorkflowTask_org_instance_step_key" ON "WorkflowTask"("organizationId", "instanceId", "stepKey");
CREATE INDEX "WorkflowTask_org_assignee_status_id_idx" ON "WorkflowTask"("organizationId", "assigneeMembershipId", "status", "id");
ALTER TABLE "WorkflowTask" ADD CONSTRAINT "WorkflowTask_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkflowTask" ADD CONSTRAINT "WorkflowTask_instance_fkey" FOREIGN KEY ("organizationId", "instanceId") REFERENCES "WorkflowInstance"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkflowTask" ADD CONSTRAINT "WorkflowTask_assignee_fkey" FOREIGN KEY ("organizationId", "assigneeMembershipId") REFERENCES "Membership"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkflowTask" ADD CONSTRAINT "WorkflowTask_delegated_from_fkey" FOREIGN KEY ("organizationId", "delegatedFromMembershipId") REFERENCES "Membership"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "WorkflowDelegation" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "delegatorMembershipId" TEXT NOT NULL,
  "delegateMembershipId" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "reason" TEXT,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkflowDelegation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkflowDelegation_organizationId_id_key" ON "WorkflowDelegation"("organizationId", "id");
CREATE INDEX "WorkflowDelegation_org_delegator_dates_id_idx" ON "WorkflowDelegation"("organizationId", "delegatorMembershipId", "startsAt", "endsAt", "id");
CREATE INDEX "WorkflowDelegation_org_delegate_dates_id_idx" ON "WorkflowDelegation"("organizationId", "delegateMembershipId", "startsAt", "endsAt", "id");
ALTER TABLE "WorkflowDelegation" ADD CONSTRAINT "WorkflowDelegation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkflowDelegation" ADD CONSTRAINT "WorkflowDelegation_delegator_fkey" FOREIGN KEY ("organizationId", "delegatorMembershipId") REFERENCES "Membership"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkflowDelegation" ADD CONSTRAINT "WorkflowDelegation_delegate_fkey" FOREIGN KEY ("organizationId", "delegateMembershipId") REFERENCES "Membership"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "Notification" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "recipientMembershipId" TEXT NOT NULL,
  "channel" "NotificationChannel" NOT NULL DEFAULT 'IN_APP',
  "status" "NotificationStatus" NOT NULL DEFAULT 'UNREAD',
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "resourceType" TEXT,
  "resourceId" TEXT,
  "metadata" JSONB,
  "readAt" TIMESTAMP(3),
  "dismissedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Notification_organizationId_id_key" ON "Notification"("organizationId", "id");
CREATE INDEX "Notification_org_recipient_status_created_id_idx" ON "Notification"("organizationId", "recipientMembershipId", "status", "createdAt", "id");
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipient_fkey" FOREIGN KEY ("organizationId", "recipientMembershipId") REFERENCES "Membership"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ExpenseReport" ADD COLUMN "receiptObjectKey" TEXT;
ALTER TABLE "ExpenseReport" ADD COLUMN "receiptSha256" TEXT;
ALTER TABLE "ExpenseReport" ADD COLUMN "receiptContentType" TEXT;
ALTER TABLE "ExpenseReport" ADD COLUMN "receiptSizeBytes" INTEGER;
ALTER TABLE "WorkforcePlan" ADD COLUMN "approvedByMembershipId" TEXT;
ALTER TABLE "WorkforcePlan" ADD COLUMN "exportReference" TEXT;
ALTER TABLE "TravelRequest" ADD COLUMN "approvedByMembershipId" TEXT;
ALTER TABLE "TravelRequest" ADD COLUMN "accountingExportReference" TEXT;
CREATE TYPE "WorkforceScenarioStatus" AS ENUM ('DRAFT', 'SELECTED', 'ARCHIVED');
CREATE TABLE "WorkforceScenario" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "planId" TEXT NOT NULL, "name" TEXT NOT NULL,
  "budgetMinor" INTEGER NOT NULL, "plannedHeadcount" INTEGER NOT NULL,
  "status" "WorkforceScenarioStatus" NOT NULL DEFAULT 'DRAFT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkforceScenario_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkforceScenario_organizationId_id_key" ON "WorkforceScenario"("organizationId", "id");
CREATE UNIQUE INDEX "WorkforceScenario_plan_name_key" ON "WorkforceScenario"("organizationId", "planId", "name");
CREATE INDEX "WorkforceScenario_plan_status_idx" ON "WorkforceScenario"("organizationId", "planId", "status", "id");
ALTER TABLE "WorkforceScenario" ADD CONSTRAINT "WorkforceScenario_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkforceScenario" ADD CONSTRAINT "WorkforceScenario_plan_fkey" FOREIGN KEY ("organizationId", "planId") REFERENCES "WorkforcePlan"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

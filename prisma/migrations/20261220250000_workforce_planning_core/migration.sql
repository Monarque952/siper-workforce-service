CREATE TYPE "WorkforcePlanStatus" AS ENUM ('DRAFT', 'APPROVED', 'ARCHIVED');
CREATE TYPE "WorkforceOpeningStatus" AS ENUM ('OPEN', 'FILLED', 'CANCELLED');
CREATE TABLE "WorkforcePlan" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "budgetMinor" INTEGER NOT NULL,
    "plannedHeadcount" INTEGER NOT NULL,
    "status" "WorkforcePlanStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WorkforcePlan_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WorkforceOpening" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "departmentName" TEXT,
    "targetDate" DATE,
    "status" "WorkforceOpeningStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WorkforceOpening_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkforcePlan_organizationId_year_key" ON "WorkforcePlan"("organizationId", "year");
CREATE UNIQUE INDEX "WorkforcePlan_organizationId_id_key" ON "WorkforcePlan"("organizationId", "id");
CREATE INDEX "WorkforcePlan_organizationId_status_year_idx" ON "WorkforcePlan"("organizationId", "status", "year");
CREATE UNIQUE INDEX "WorkforceOpening_organizationId_id_key" ON "WorkforceOpening"("organizationId", "id");
CREATE INDEX "WorkforceOpening_plan_lookup_idx" ON "WorkforceOpening"("organizationId", "planId", "status", "targetDate", "id");
ALTER TABLE "WorkforcePlan" ADD CONSTRAINT "WorkforcePlan_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkforceOpening" ADD CONSTRAINT "WorkforceOpening_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkforceOpening" ADD CONSTRAINT "WorkforceOpening_plan_fkey" FOREIGN KEY ("organizationId", "planId") REFERENCES "WorkforcePlan"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

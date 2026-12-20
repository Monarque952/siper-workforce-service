CREATE TYPE "SuccessionReadiness" AS ENUM ('READY', 'DEVELOPING', 'AT_RISK');
CREATE TYPE "SuccessionPlanStatus" AS ENUM ('ACTIVE', 'ARCHIVED');
CREATE TABLE "SuccessionPlan" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "roleTitle" TEXT NOT NULL,
    "incumbentEmployeeId" TEXT NOT NULL,
    "successorEmployeeId" TEXT,
    "readiness" "SuccessionReadiness" NOT NULL DEFAULT 'DEVELOPING',
    "targetDate" DATE,
    "notes" TEXT,
    "status" "SuccessionPlanStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SuccessionPlan_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SuccessionPlan_organizationId_id_key" ON "SuccessionPlan"("organizationId", "id");
CREATE INDEX "SuccessionPlan_organizationId_incumbentEmployeeId_status_id_idx" ON "SuccessionPlan"("organizationId", "incumbentEmployeeId", "status", "id");
CREATE INDEX "SuccessionPlan_readiness_target_idx" ON "SuccessionPlan"("organizationId", "readiness", "targetDate");
ALTER TABLE "SuccessionPlan" ADD CONSTRAINT "SuccessionPlan_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SuccessionPlan" ADD CONSTRAINT "SuccessionPlan_incumbent_fkey" FOREIGN KEY ("organizationId", "incumbentEmployeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SuccessionPlan" ADD CONSTRAINT "SuccessionPlan_successor_fkey" FOREIGN KEY ("organizationId", "successorEmployeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

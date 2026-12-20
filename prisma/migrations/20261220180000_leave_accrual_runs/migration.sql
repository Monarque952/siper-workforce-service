ALTER TABLE "LeavePolicy" ADD COLUMN "accrualEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "LeavePolicy" ADD COLUMN "carryOverLimit" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE "LeaveAccrualRun" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "createdCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeaveAccrualRun_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LeaveAccrualRun_organizationId_policyId_year_key" ON "LeaveAccrualRun"("organizationId", "policyId", "year");
CREATE INDEX "LeaveAccrualRun_organizationId_year_idx" ON "LeaveAccrualRun"("organizationId", "year");
ALTER TABLE "LeaveAccrualRun" ADD CONSTRAINT "LeaveAccrualRun_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeaveAccrualRun" ADD CONSTRAINT "LeaveAccrualRun_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "LeavePolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

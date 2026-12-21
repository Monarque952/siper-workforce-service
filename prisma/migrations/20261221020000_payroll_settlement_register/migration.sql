CREATE TYPE "PayrollSettlementMethod" AS ENUM ('BANK_TRANSFER', 'MOBILE_MONEY', 'CASH', 'OTHER');
CREATE TYPE "PayrollSettlementStatus" AS ENUM ('RECORDED', 'BANK_CONFIRMED', 'PARTIAL', 'FAILED', 'RECONCILED');
CREATE TYPE "PayrollSettlementLineStatus" AS ENUM ('RECORDED', 'CONFIRMED', 'FAILED');

CREATE TABLE "PayrollSettlement" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "periodId" TEXT NOT NULL,
  "method" "PayrollSettlementMethod" NOT NULL,
  "status" "PayrollSettlementStatus" NOT NULL DEFAULT 'RECORDED',
  "bankName" TEXT,
  "externalReference" TEXT,
  "totalAmountMinor" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'CDF',
  "executedAt" DATE,
  "notes" TEXT,
  "recordedByMembershipId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayrollSettlement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayrollSettlement_organizationId_id_key" ON "PayrollSettlement"("organizationId", "id");
CREATE INDEX "PayrollSettlement_org_period_status_executed_id_idx" ON "PayrollSettlement"("organizationId", "periodId", "status", "executedAt", "id");
ALTER TABLE "PayrollSettlement" ADD CONSTRAINT "PayrollSettlement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollSettlement" ADD CONSTRAINT "PayrollSettlement_period_fkey" FOREIGN KEY ("organizationId", "periodId") REFERENCES "PayrollPeriod"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PayrollSettlementLine" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "settlementId" TEXT NOT NULL,
  "resultId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "amountMinor" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'CDF',
  "status" "PayrollSettlementLineStatus" NOT NULL DEFAULT 'RECORDED',
  "externalReference" TEXT,
  "executedAt" DATE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayrollSettlementLine_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayrollSettlementLine_organizationId_id_key" ON "PayrollSettlementLine"("organizationId", "id");
CREATE UNIQUE INDEX "PayrollSettlementLine_org_settlement_result_key" ON "PayrollSettlementLine"("organizationId", "settlementId", "resultId");
CREATE INDEX "PayrollSettlementLine_org_settlement_status_id_idx" ON "PayrollSettlementLine"("organizationId", "settlementId", "status", "id");
ALTER TABLE "PayrollSettlementLine" ADD CONSTRAINT "PayrollSettlementLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollSettlementLine" ADD CONSTRAINT "PayrollSettlementLine_settlement_fkey" FOREIGN KEY ("organizationId", "settlementId") REFERENCES "PayrollSettlement"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollSettlementLine" ADD CONSTRAINT "PayrollSettlementLine_result_fkey" FOREIGN KEY ("organizationId", "resultId") REFERENCES "PayrollResult"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollSettlementLine" ADD CONSTRAINT "PayrollSettlementLine_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PayrollConfiguration" ALTER COLUMN "currency" SET DEFAULT 'CDF';
ALTER TABLE "CompensationRecord" ALTER COLUMN "currency" SET DEFAULT 'CDF';
ALTER TABLE "PayrollInput" ALTER COLUMN "currency" SET DEFAULT 'CDF';
ALTER TABLE "PayrollResult" ALTER COLUMN "currency" SET DEFAULT 'CDF';

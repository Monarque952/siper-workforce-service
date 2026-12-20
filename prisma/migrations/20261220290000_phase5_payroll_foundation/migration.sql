CREATE TYPE "CompensationKind" AS ENUM ('BASE_SALARY', 'BONUS', 'ALLOWANCE', 'DEDUCTION', 'BENEFIT');
CREATE TYPE "CompensationFrequency" AS ENUM ('ONE_OFF', 'HOURLY', 'MONTHLY', 'ANNUAL');
CREATE TYPE "CompensationStatus" AS ENUM ('ACTIVE', 'SUPERSEDED', 'CANCELLED');
CREATE TYPE "PayrollConfigurationStatus" AS ENUM ('DRAFT', 'ACTIVE', 'RETIRED');
CREATE TYPE "PayrollPeriodStatus" AS ENUM ('OPEN', 'CALCULATING', 'CALCULATED', 'SUBMITTED', 'APPROVED', 'PAID', 'BLOCKED', 'CANCELLED');
CREATE TYPE "PayrollInputKind" AS ENUM ('BASE_SALARY', 'BONUS', 'ALLOWANCE', 'DEDUCTION', 'BENEFIT', 'OTHER');
CREATE TYPE "PayrollResultStatus" AS ENUM ('BLOCKED', 'CALCULATED', 'APPROVED', 'VOIDED');
CREATE TYPE "PayrollCorrectionKind" AS ENUM ('ADJUSTMENT', 'REVERSAL');
CREATE TYPE "PayrollTransferDirection" AS ENUM ('EXPORT', 'IMPORT');
CREATE TYPE "PayrollTransferStatus" AS ENUM ('PREPARED', 'SENT', 'ACKNOWLEDGED', 'FAILED');

CREATE TABLE "PayrollConfiguration" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "jurisdictionCode" TEXT NOT NULL,
  "providerCode" TEXT NOT NULL,
  "rulesetVersion" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "status" "PayrollConfigurationStatus" NOT NULL DEFAULT 'DRAFT',
  "effectiveFrom" DATE NOT NULL,
  "effectiveTo" DATE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayrollConfiguration_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayrollConfiguration_organizationId_id_key" ON "PayrollConfiguration"("organizationId", "id");
CREATE UNIQUE INDEX "PayrollConfiguration_org_jurisdiction_provider_ruleset_key" ON "PayrollConfiguration"("organizationId", "jurisdictionCode", "providerCode", "rulesetVersion");
CREATE INDEX "PayrollConfiguration_org_status_effective_id_idx" ON "PayrollConfiguration"("organizationId", "status", "effectiveFrom", "id");
ALTER TABLE "PayrollConfiguration" ADD CONSTRAINT "PayrollConfiguration_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "CompensationRecord" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "kind" "CompensationKind" NOT NULL,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "amountMinor" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "frequency" "CompensationFrequency" NOT NULL,
  "effectiveFrom" DATE NOT NULL,
  "effectiveTo" DATE,
  "status" "CompensationStatus" NOT NULL DEFAULT 'ACTIVE',
  "sourceReference" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "archivedAt" TIMESTAMP(3),
  CONSTRAINT "CompensationRecord_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CompensationRecord_organizationId_id_key" ON "CompensationRecord"("organizationId", "id");
CREATE INDEX "CompensationRecord_org_employee_kind_effective_id_idx" ON "CompensationRecord"("organizationId", "employeeId", "kind", "effectiveFrom", "id");
CREATE INDEX "CompensationRecord_org_status_effective_idx" ON "CompensationRecord"("organizationId", "status", "effectiveFrom");
ALTER TABLE "CompensationRecord" ADD CONSTRAINT "CompensationRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CompensationRecord" ADD CONSTRAINT "CompensationRecord_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PayrollPeriod" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "configurationId" TEXT NOT NULL,
  "periodStart" DATE NOT NULL,
  "periodEnd" DATE NOT NULL,
  "status" "PayrollPeriodStatus" NOT NULL DEFAULT 'OPEN',
  "blockedReason" TEXT,
  "submittedAt" TIMESTAMP(3),
  "approvedAt" TIMESTAMP(3),
  "paidAt" TIMESTAMP(3),
  "approvedByMembershipId" TEXT,
  "providerReference" TEXT,
  "exportReference" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayrollPeriod_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayrollPeriod_organizationId_id_key" ON "PayrollPeriod"("organizationId", "id");
CREATE UNIQUE INDEX "PayrollPeriod_org_start_end_key" ON "PayrollPeriod"("organizationId", "periodStart", "periodEnd");
CREATE INDEX "PayrollPeriod_org_status_start_id_idx" ON "PayrollPeriod"("organizationId", "status", "periodStart", "id");
ALTER TABLE "PayrollPeriod" ADD CONSTRAINT "PayrollPeriod_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollPeriod" ADD CONSTRAINT "PayrollPeriod_configuration_fkey" FOREIGN KEY ("organizationId", "configurationId") REFERENCES "PayrollConfiguration"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PayrollInput" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "periodId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "kind" "PayrollInputKind" NOT NULL,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "amountMinor" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "sourceReference" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PayrollInput_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayrollInput_organizationId_id_key" ON "PayrollInput"("organizationId", "id");
CREATE INDEX "PayrollInput_org_period_employee_id_idx" ON "PayrollInput"("organizationId", "periodId", "employeeId", "id");
ALTER TABLE "PayrollInput" ADD CONSTRAINT "PayrollInput_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollInput" ADD CONSTRAINT "PayrollInput_period_fkey" FOREIGN KEY ("organizationId", "periodId") REFERENCES "PayrollPeriod"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollInput" ADD CONSTRAINT "PayrollInput_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PayrollResult" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "periodId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "grossMinor" INTEGER NOT NULL DEFAULT 0,
  "deductionsMinor" INTEGER NOT NULL DEFAULT 0,
  "netMinor" INTEGER NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "status" "PayrollResultStatus" NOT NULL DEFAULT 'BLOCKED',
  "calculationVersion" TEXT,
  "blockedReason" TEXT,
  "approvedAt" TIMESTAMP(3),
  "approvedByMembershipId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayrollResult_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayrollResult_organizationId_id_key" ON "PayrollResult"("organizationId", "id");
CREATE UNIQUE INDEX "PayrollResult_org_period_employee_key" ON "PayrollResult"("organizationId", "periodId", "employeeId");
CREATE INDEX "PayrollResult_org_period_status_id_idx" ON "PayrollResult"("organizationId", "periodId", "status", "id");
ALTER TABLE "PayrollResult" ADD CONSTRAINT "PayrollResult_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollResult" ADD CONSTRAINT "PayrollResult_period_fkey" FOREIGN KEY ("organizationId", "periodId") REFERENCES "PayrollPeriod"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollResult" ADD CONSTRAINT "PayrollResult_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PayrollCorrection" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "resultId" TEXT NOT NULL,
  "kind" "PayrollCorrectionKind" NOT NULL,
  "reason" TEXT NOT NULL,
  "deltaGrossMinor" INTEGER NOT NULL DEFAULT 0,
  "deltaDeductionsMinor" INTEGER NOT NULL DEFAULT 0,
  "deltaNetMinor" INTEGER NOT NULL DEFAULT 0,
  "approvedAt" TIMESTAMP(3),
  "approvedByMembershipId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PayrollCorrection_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayrollCorrection_organizationId_id_key" ON "PayrollCorrection"("organizationId", "id");
CREATE INDEX "PayrollCorrection_org_result_created_id_idx" ON "PayrollCorrection"("organizationId", "resultId", "createdAt", "id");
ALTER TABLE "PayrollCorrection" ADD CONSTRAINT "PayrollCorrection_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollCorrection" ADD CONSTRAINT "PayrollCorrection_result_fkey" FOREIGN KEY ("organizationId", "resultId") REFERENCES "PayrollResult"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PayslipMetadata" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "resultId" TEXT NOT NULL,
  "objectKey" TEXT NOT NULL,
  "sha256" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "deliveredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayslipMetadata_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayslipMetadata_organizationId_id_key" ON "PayslipMetadata"("organizationId", "id");
CREATE UNIQUE INDEX "PayslipMetadata_org_result_key" ON "PayslipMetadata"("organizationId", "resultId");
CREATE INDEX "PayslipMetadata_org_delivered_id_idx" ON "PayslipMetadata"("organizationId", "deliveredAt", "id");
ALTER TABLE "PayslipMetadata" ADD CONSTRAINT "PayslipMetadata_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayslipMetadata" ADD CONSTRAINT "PayslipMetadata_result_fkey" FOREIGN KEY ("organizationId", "resultId") REFERENCES "PayrollResult"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PayrollTransfer" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "periodId" TEXT NOT NULL,
  "direction" "PayrollTransferDirection" NOT NULL,
  "providerCode" TEXT NOT NULL,
  "status" "PayrollTransferStatus" NOT NULL DEFAULT 'PREPARED',
  "externalReference" TEXT,
  "payloadSha256" TEXT,
  "errorCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayrollTransfer_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayrollTransfer_organizationId_id_key" ON "PayrollTransfer"("organizationId", "id");
CREATE INDEX "PayrollTransfer_org_period_direction_status_id_idx" ON "PayrollTransfer"("organizationId", "periodId", "direction", "status", "id");
ALTER TABLE "PayrollTransfer" ADD CONSTRAINT "PayrollTransfer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollTransfer" ADD CONSTRAINT "PayrollTransfer_period_fkey" FOREIGN KEY ("organizationId", "periodId") REFERENCES "PayrollPeriod"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

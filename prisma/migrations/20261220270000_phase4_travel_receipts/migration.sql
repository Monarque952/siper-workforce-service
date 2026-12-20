CREATE TYPE "TravelRequestStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED');
ALTER TABLE "ExpenseReport" ADD COLUMN "receiptReference" TEXT;
ALTER TABLE "ExpenseReport" ADD COLUMN "accountingExportReference" TEXT;
ALTER TABLE "ExpenseReport" ADD COLUMN "approvedByMembershipId" TEXT;
ALTER TABLE "ExpenseReport" ADD COLUMN "reimbursedByMembershipId" TEXT;
CREATE TABLE "TravelRequest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "estimatedAmountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "status" "TravelRequestStatus" NOT NULL DEFAULT 'DRAFT',
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TravelRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TravelRequest_organizationId_id_key" ON "TravelRequest"("organizationId", "id");
CREATE INDEX "TravelRequest_employee_status_start_idx" ON "TravelRequest"("organizationId", "employeeId", "status", "startDate", "id");
ALTER TABLE "TravelRequest" ADD CONSTRAINT "TravelRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TravelRequest" ADD CONSTRAINT "TravelRequest_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

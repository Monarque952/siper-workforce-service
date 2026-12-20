CREATE TYPE "ExpenseReportStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'REIMBURSED', 'CANCELLED');
CREATE TABLE "ExpenseReport" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "status" "ExpenseReportStatus" NOT NULL DEFAULT 'DRAFT',
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "reimbursedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ExpenseReport_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ExpenseItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "merchant" TEXT,
    "amountMinor" INTEGER NOT NULL,
    "incurredOn" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ExpenseItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ExpenseReport_organizationId_id_key" ON "ExpenseReport"("organizationId", "id");
CREATE INDEX "ExpenseReport_organizationId_employeeId_status_id_idx" ON "ExpenseReport"("organizationId", "employeeId", "status", "id");
CREATE UNIQUE INDEX "ExpenseItem_organizationId_id_key" ON "ExpenseItem"("organizationId", "id");
CREATE INDEX "ExpenseItem_report_lookup_idx" ON "ExpenseItem"("organizationId", "reportId", "incurredOn", "id");
ALTER TABLE "ExpenseReport" ADD CONSTRAINT "ExpenseReport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ExpenseReport" ADD CONSTRAINT "ExpenseReport_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ExpenseItem" ADD CONSTRAINT "ExpenseItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ExpenseItem" ADD CONSTRAINT "ExpenseItem_report_fkey" FOREIGN KEY ("organizationId", "reportId") REFERENCES "ExpenseReport"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

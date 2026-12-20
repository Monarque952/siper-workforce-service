CREATE TYPE "TeleworkLocation" AS ENUM ('HOME', 'COWORKING', 'OTHER');
CREATE TYPE "TeleworkStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');
CREATE TABLE "TeleworkPolicy" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "maxDaysPerWeek" INTEGER NOT NULL,
    "requireApproval" BOOLEAN NOT NULL DEFAULT true,
    "homeAllowed" BOOLEAN NOT NULL DEFAULT true,
    "coworkingAllowed" BOOLEAN NOT NULL DEFAULT false,
    "otherAllowed" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TeleworkPolicy_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "TeleworkDeclaration" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "workDate" DATE NOT NULL,
    "location" "TeleworkLocation" NOT NULL,
    "status" "TeleworkStatus" NOT NULL DEFAULT 'DRAFT',
    "note" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TeleworkDeclaration_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TeleworkPolicy_organizationId_name_key" ON "TeleworkPolicy"("organizationId", "name");
CREATE INDEX "TeleworkPolicy_organizationId_active_idx" ON "TeleworkPolicy"("organizationId", "active");
CREATE UNIQUE INDEX "TeleworkDeclaration_organizationId_employeeId_workDate_key" ON "TeleworkDeclaration"("organizationId", "employeeId", "workDate");
CREATE INDEX "TeleworkDeclaration_organizationId_employeeId_workDate_status_idx" ON "TeleworkDeclaration"("organizationId", "employeeId", "workDate", "status");
ALTER TABLE "TeleworkPolicy" ADD CONSTRAINT "TeleworkPolicy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TeleworkDeclaration" ADD CONSTRAINT "TeleworkDeclaration_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TeleworkDeclaration" ADD CONSTRAINT "TeleworkDeclaration_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TeleworkDeclaration" ADD CONSTRAINT "TeleworkDeclaration_policy_fkey" FOREIGN KEY ("policyId") REFERENCES "TeleworkPolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

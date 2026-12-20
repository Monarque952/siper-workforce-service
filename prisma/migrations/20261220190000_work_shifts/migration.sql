CREATE TYPE "ShiftAssignmentStatus" AS ENUM ('PLANNED', 'COMPLETED', 'CANCELLED');
CREATE TABLE "WorkShift" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "endMinute" INTEGER NOT NULL,
    "breakMinutes" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WorkShift_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WorkShiftAssignment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "workDate" DATE NOT NULL,
    "status" "ShiftAssignmentStatus" NOT NULL DEFAULT 'PLANNED',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WorkShiftAssignment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkShift_organizationId_name_key" ON "WorkShift"("organizationId", "name");
CREATE INDEX "WorkShift_organizationId_active_idx" ON "WorkShift"("organizationId", "active");
CREATE UNIQUE INDEX "WorkShiftAssignment_organizationId_employeeId_workDate_key" ON "WorkShiftAssignment"("organizationId", "employeeId", "workDate");
CREATE INDEX "WorkShiftAssignment_organizationId_workDate_status_idx" ON "WorkShiftAssignment"("organizationId", "workDate", "status");
ALTER TABLE "WorkShift" ADD CONSTRAINT "WorkShift_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkShiftAssignment" ADD CONSTRAINT "WorkShiftAssignment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkShiftAssignment" ADD CONSTRAINT "WorkShiftAssignment_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkShiftAssignment" ADD CONSTRAINT "WorkShiftAssignment_shift_fkey" FOREIGN KEY ("shiftId") REFERENCES "WorkShift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

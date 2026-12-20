ALTER TABLE "Establishment" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Department" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Position" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Employee" ADD COLUMN "archivedAt" TIMESTAMP(3);
ALTER TABLE "Attendance" ADD COLUMN "deletedAt" TIMESTAMP(3);
ALTER TABLE "Dependent" ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE INDEX "Establishment_organizationId_active_idx" ON "Establishment"("organizationId", "active");
CREATE INDEX "Department_organizationId_active_idx" ON "Department"("organizationId", "active");
CREATE INDEX "Position_organizationId_active_idx" ON "Position"("organizationId", "active");
CREATE INDEX "Employee_organizationId_archivedAt_idx" ON "Employee"("organizationId", "archivedAt");
CREATE INDEX "Attendance_organizationId_deletedAt_idx" ON "Attendance"("organizationId", "deletedAt");
CREATE INDEX "Dependent_organizationId_deletedAt_idx" ON "Dependent"("organizationId", "deletedAt");

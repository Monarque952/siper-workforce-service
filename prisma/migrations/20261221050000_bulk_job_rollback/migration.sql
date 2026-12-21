CREATE TABLE "BulkJobMutation" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "jobId" TEXT NOT NULL,
  "resourceType" TEXT NOT NULL,
  "resourceId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "rolledBackAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BulkJobMutation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BulkJobMutation_organizationId_id_key" ON "BulkJobMutation"("organizationId", "id");
CREATE UNIQUE INDEX "BulkJobMutation_org_job_resource_key" ON "BulkJobMutation"("organizationId", "jobId", "resourceType", "resourceId");
CREATE INDEX "BulkJobMutation_org_job_rollback_id_idx" ON "BulkJobMutation"("organizationId", "jobId", "rolledBackAt", "id");
ALTER TABLE "BulkJobMutation" ADD CONSTRAINT "BulkJobMutation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BulkJobMutation" ADD CONSTRAINT "BulkJobMutation_job_fkey" FOREIGN KEY ("organizationId", "jobId") REFERENCES "BulkJob"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LeaveRequest" ADD COLUMN "supportingDocumentId" TEXT;
CREATE INDEX "LeaveRequest_organizationId_supportingDocumentId_idx" ON "LeaveRequest"("organizationId", "supportingDocumentId");
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_supportingDocumentId_fkey" FOREIGN KEY ("supportingDocumentId") REFERENCES "EmployeeDocument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

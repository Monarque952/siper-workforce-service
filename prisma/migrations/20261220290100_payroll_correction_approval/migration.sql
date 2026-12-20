CREATE TYPE "PayrollCorrectionStatus" AS ENUM ('PROPOSED', 'APPROVED', 'REJECTED');
ALTER TABLE "PayrollCorrection" ADD COLUMN "status" "PayrollCorrectionStatus" NOT NULL DEFAULT 'PROPOSED';
CREATE INDEX "PayrollCorrection_org_result_status_created_id_idx" ON "PayrollCorrection"("organizationId", "resultId", "status", "createdAt", "id");

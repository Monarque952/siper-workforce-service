CREATE TYPE "TrainingCertificationStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'REVOKED');
CREATE TABLE "TrainingCertification" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "issuer" TEXT,
    "credentialCode" TEXT,
    "issuedAt" DATE NOT NULL,
    "expiresAt" DATE,
    "status" "TrainingCertificationStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TrainingCertification_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "TrainingCertificationRenewal" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "certificationId" TEXT NOT NULL,
    "issuedAt" DATE NOT NULL,
    "expiresAt" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TrainingCertificationRenewal_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TrainingCertification_organizationId_id_key" ON "TrainingCertification"("organizationId", "id");
CREATE INDEX "TrainingCertification_organizationId_employeeId_status_id_idx" ON "TrainingCertification"("organizationId", "employeeId", "status", "id");
CREATE INDEX "TrainingCertification_organizationId_expiresAt_idx" ON "TrainingCertification"("organizationId", "expiresAt");
CREATE UNIQUE INDEX "TrainingCertificationRenewal_organizationId_certificationId_issuedAt_key" ON "TrainingCertificationRenewal"("organizationId", "certificationId", "issuedAt");
CREATE INDEX "TrainingCertificationRenewal_certification_lookup_idx" ON "TrainingCertificationRenewal"("organizationId", "certificationId", "issuedAt");
ALTER TABLE "TrainingCertification" ADD CONSTRAINT "TrainingCertification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrainingCertification" ADD CONSTRAINT "TrainingCertification_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrainingCertificationRenewal" ADD CONSTRAINT "TrainingCertificationRenewal_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrainingCertificationRenewal" ADD CONSTRAINT "TrainingCertificationRenewal_certification_fkey" FOREIGN KEY ("organizationId", "certificationId") REFERENCES "TrainingCertification"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "OffboardingCase" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "OnboardingStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "startDate" DATE,
    "dueDate" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OffboardingCase_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "OffboardingTask" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "offboardingCaseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "OnboardingTaskStatus" NOT NULL DEFAULT 'TODO',
    "dueDate" DATE,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OffboardingTask_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OffboardingCase_organizationId_id_key" ON "OffboardingCase"("organizationId", "id");
CREATE INDEX "OffboardingCase_organizationId_employeeId_status_id_idx" ON "OffboardingCase"("organizationId", "employeeId", "status", "id");
CREATE INDEX "OffboardingTask_organizationId_offboardingCaseId_id_idx" ON "OffboardingTask"("organizationId", "offboardingCaseId", "id");
CREATE INDEX "OffboardingTask_organizationId_status_id_idx" ON "OffboardingTask"("organizationId", "status", "id");
ALTER TABLE "OffboardingCase" ADD CONSTRAINT "OffboardingCase_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OffboardingCase" ADD CONSTRAINT "OffboardingCase_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OffboardingTask" ADD CONSTRAINT "OffboardingTask_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OffboardingTask" ADD CONSTRAINT "OffboardingTask_case_fkey" FOREIGN KEY ("organizationId", "offboardingCaseId") REFERENCES "OffboardingCase"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

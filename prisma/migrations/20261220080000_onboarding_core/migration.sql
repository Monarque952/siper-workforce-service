CREATE TYPE "OnboardingStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED');
CREATE TYPE "OnboardingTaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED');

CREATE TABLE "OnboardingCase" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "status" "OnboardingStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "startDate" DATE,
    "dueDate" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OnboardingCase_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "OnboardingTask" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "onboardingCaseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "OnboardingTaskStatus" NOT NULL DEFAULT 'TODO',
    "dueDate" DATE,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OnboardingTask_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OnboardingCase_organizationId_id_key" ON "OnboardingCase"("organizationId", "id");
CREATE INDEX "OnboardingCase_organizationId_employeeId_status_id_idx" ON "OnboardingCase"("organizationId", "employeeId", "status", "id");
CREATE INDEX "OnboardingTask_organizationId_onboardingCaseId_id_idx" ON "OnboardingTask"("organizationId", "onboardingCaseId", "id");
CREATE INDEX "OnboardingTask_organizationId_status_id_idx" ON "OnboardingTask"("organizationId", "status", "id");
ALTER TABLE "OnboardingCase" ADD CONSTRAINT "OnboardingCase_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OnboardingCase" ADD CONSTRAINT "OnboardingCase_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OnboardingTask" ADD CONSTRAINT "OnboardingTask_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OnboardingTask" ADD CONSTRAINT "OnboardingTask_case_fkey" FOREIGN KEY ("organizationId", "onboardingCaseId") REFERENCES "OnboardingCase"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

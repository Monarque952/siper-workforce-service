CREATE TYPE "TrainingSessionStatus" AS ENUM ('PLANNED', 'OPEN', 'COMPLETED', 'CANCELLED');
CREATE TYPE "TrainingEnrollmentStatus" AS ENUM ('REGISTERED', 'COMPLETED', 'CANCELLED');
CREATE TABLE "TrainingCourse" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TrainingCourse_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "TrainingSession" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER,
    "status" "TrainingSessionStatus" NOT NULL DEFAULT 'PLANNED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TrainingSession_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "TrainingEnrollment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "status" "TrainingEnrollmentStatus" NOT NULL DEFAULT 'REGISTERED',
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TrainingEnrollment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TrainingCourse_organizationId_code_key" ON "TrainingCourse"("organizationId", "code");
CREATE UNIQUE INDEX "TrainingCourse_organizationId_id_key" ON "TrainingCourse"("organizationId", "id");
CREATE INDEX "TrainingCourse_organizationId_active_id_idx" ON "TrainingCourse"("organizationId", "active", "id");
CREATE UNIQUE INDEX "TrainingSession_organizationId_id_key" ON "TrainingSession"("organizationId", "id");
CREATE INDEX "TrainingSession_organizationId_startsAt_status_id_idx" ON "TrainingSession"("organizationId", "startsAt", "status", "id");
CREATE UNIQUE INDEX "TrainingEnrollment_organizationId_sessionId_employeeId_key" ON "TrainingEnrollment"("organizationId", "sessionId", "employeeId");
CREATE INDEX "TrainingEnrollment_organizationId_employeeId_status_id_idx" ON "TrainingEnrollment"("organizationId", "employeeId", "status", "id");
ALTER TABLE "TrainingCourse" ADD CONSTRAINT "TrainingCourse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrainingSession" ADD CONSTRAINT "TrainingSession_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrainingSession" ADD CONSTRAINT "TrainingSession_course_fkey" FOREIGN KEY ("organizationId", "courseId") REFERENCES "TrainingCourse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrainingEnrollment" ADD CONSTRAINT "TrainingEnrollment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrainingEnrollment" ADD CONSTRAINT "TrainingEnrollment_session_fkey" FOREIGN KEY ("organizationId", "sessionId") REFERENCES "TrainingSession"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrainingEnrollment" ADD CONSTRAINT "TrainingEnrollment_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

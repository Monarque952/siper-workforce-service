CREATE TABLE "OvertimeRule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "weeklyMinutesThreshold" INTEGER NOT NULL,
    "dailyMinutesThreshold" INTEGER,
    "multiplierPercent" INTEGER NOT NULL DEFAULT 125,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OvertimeRule_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OvertimeRule_organizationId_name_key" ON "OvertimeRule"("organizationId", "name");
CREATE INDEX "OvertimeRule_organizationId_active_idx" ON "OvertimeRule"("organizationId", "active");
ALTER TABLE "OvertimeRule" ADD CONSTRAINT "OvertimeRule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

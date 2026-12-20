ALTER TABLE "LeaveRequest" ADD COLUMN "holidayCalendarId" TEXT;
CREATE INDEX "LeaveRequest_holidayCalendarId_idx" ON "LeaveRequest"("holidayCalendarId");
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_holidayCalendarId_fkey" FOREIGN KEY ("holidayCalendarId") REFERENCES "HolidayCalendar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

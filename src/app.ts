import { createHash, randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { changeLocalPassword, createLocalAccountRecord, hashPassword, loginLocal, recordAuthAudit, revokeAllLocalSessions, revokeLocalSession, validateEmail, type Authenticate } from "./auth.js";
import { ApiError } from "./errors.js";
import { recordMutation } from "./platform.js";
import {
  application, applicationInput, applicationPage, applicationPatch, applications, candidate, candidateInput,
  candidatePage, candidatePatch, candidates, createApplication, createCandidate, createRequisition,
  deleteApplication, deleteCandidate, deleteRequisition, requisition, requisitionInput, requisitionPage,
  requisitionPatch, requisitions, updateApplication, updateCandidate, updateRequisition
} from "./recruiting.js";
import {
  cases, createCase, createTask, deleteCase, deleteTask, onboardingCase, onboardingCaseInput,
  onboardingCasePage, onboardingCasePatch, onboardingTaskInput, onboardingTaskPage, onboardingTaskPatch,
  task, tasks, updateCase, updateTask
} from "./onboarding.js";
import { createDocument, deleteDocument, document, documentInput, documentPage, documentPatch, documents, downloadDocumentContent, updateDocument, uploadDocumentContent } from "./documents.js";
import { cases as offboardingCases, createCase as createOffboardingCase, createTask as createOffboardingTask, deleteCase as deleteOffboardingCase, deleteTask as deleteOffboardingTask, offboardingCase, offboardingCaseInput, offboardingCasePage, offboardingCasePatch, offboardingTaskInput, offboardingTaskPage, offboardingTaskPatch, task as offboardingTask, tasks as offboardingTasks, updateCase as updateOffboardingCase, updateTask as updateOffboardingTask } from "./offboarding.js";
import { createTimeEntry, deleteTimeEntry, timeEntries, timeEntry, timeEntryInput, timeEntryPage, timeEntryPatch, updateTimeEntry } from "./time.js";
import { balance, balanceInput, balancePage, balancePatch, balances, createBalance, createPolicy, deletePolicy, policies, policy, policyInput, policyPage, policyPatch, updateBalance, updatePolicy } from "./leave_admin.js";
import { calendar, calendarInput, calendarPage, calendarPatch, calendars, createCalendar, createHoliday, deleteCalendar, deleteHoliday, holiday, holidayInput, holidayPage, holidayPatch, holidays, updateCalendar, updateHoliday } from "./calendar.js";
import { assignment, assignmentInput, assignmentPage, assignmentPatch, assignments, createAssignment, createSchedule, createScheduleDay, deleteAssignment, deleteSchedule, deleteScheduleDay, schedule, scheduleDay, scheduleDayInput, scheduleDayPatch, scheduleDays, scheduleInput, schedulePage, schedulePatch, schedules, updateAssignment, updateSchedule, updateScheduleDay } from "./schedules.js";
import { createOvertimeRule, deleteOvertimeRule, overtimeRule, overtimeRuleInput, overtimeRulePage, overtimeRulePatch, overtimeRules, timeSummary, timeSummaryQuery, updateOvertimeRule } from "./overtime.js";
import { createTeleworkDeclaration, createTeleworkPolicy, deleteTeleworkDeclaration, deleteTeleworkPolicy, teleworkDeclaration, teleworkDeclarationInput, teleworkDeclarationPage, teleworkDeclarations, teleworkPolicies, teleworkPolicy, teleworkPolicyInput, teleworkPolicyPage, teleworkPolicyPatch, teleworkDeclarationPatch, updateTeleworkDeclaration, updateTeleworkPolicy } from "./telework.js";
import { accrualRun, accrualRunInput, accrualRunPage, accrualRuns, createAccrualRun } from "./leave_accrual.js";
import { createShift, createShiftAssignment, deleteShift, deleteShiftAssignment, shift, shiftAssignment, shiftAssignmentInput, shiftAssignmentPage, shiftAssignmentPatch, shiftAssignments, shiftInput, shiftPage, shiftPatch, shifts, updateShift, updateShiftAssignment } from "./shifts.js";
import { createGoal, createReview, deleteGoal, deleteReview, goal, goalInput, goalPage, goals, goalPatch, review, reviewInput, reviewPage, reviews, reviewPatch, updateGoal, updateReview } from "./performance.js";
import { certification, certificationInput, certificationPage, certificationPatch, certifications, course, courseInput, coursePage, coursePatch, courses, createCertification, createCourse, createEnrollment, createRenewal, createSession, deleteCertification, deleteCourse, deleteEnrollment, deleteSession, enrollment, enrollmentInput, enrollmentPage, enrollmentPatch, enrollments, renewal, renewalInput, renewals, session, sessionInput, sessionPage, sessionPatch, sessions, updateCertification, updateCourse, updateEnrollment, updateSession } from "./training.js";
import { createItem, createReport, deleteItem, deleteReport, item, itemInput, itemPage, itemPatch, items, report, reportInput, reportPage, reportPatch, reports, updateItem, updateReport } from "./expenses.js";
import { createOpening, createPlan, createScenario, deleteOpening, deletePlan, opening, openingInput, openingPage, openingPatch, openings, plan, planInput, planPage, planPatch, plans, scenario, scenarioInput, scenarioPage, scenarioPatch, scenarios, updateOpening, updatePlan, updateScenario } from "./planning.js";
import { createSuccessionPlan, deleteSuccessionPlan, successionPage, successionPlan, successionPlans, successionInput, successionPatch, updateSuccessionPlan } from "./succession.js";
import { createTravelRequest, deleteTravelRequest, travelInput, travelPage, travelPatch, travelRequest, travelRequests, updateTravelRequest } from "./travel.js";
import { calculatePeriod, compensation, compensationInput, compensationPage, compensationPatch, compensations, configuration, configurationInput, configurationPage, configurationPatch, configurations, correctionInput, correctionPatch, createCompensation, createConfiguration, createCorrection, createInput, createPayslip, createPeriod, createSettlement, createSettlementLine, createTransfer, deleteCompensation, deleteConfiguration, deleteInput, deletePeriod, input, inputInput, inputPage, inputs, period, periodInput, periodPage, periodPatch, periods, payslipInput, result, resultPage, results, settlement, settlementInput, settlementLine, settlementLineInput, settlementLinePage, settlementLinePatch, settlementPage, settlementPatch, settlementLines, settlements, transfer, transferInput, transferPage, transfers, transferPatch, updateCompensation, updateConfiguration, updateCorrection, updatePeriod, updateSettlement, updateSettlementLine, updateTransfer } from "./payroll.js";
import { bulkErrorInput, bulkErrorPage, bulkErrors, bulkJob, bulkJobInput, bulkJobPage, bulkJobPatch, bulkJobs, complianceInput, compliancePage, compliancePatch, complianceRequest, complianceRequests, createBulkError, createBulkJob, createComplianceRequest, createLegalHold, createRetentionPolicy, createWebhookDelivery, createWebhookSubscription, deleteBulkJob, deleteRetentionPolicy, deleteWebhookSubscription, downloadBulkOutput, legalHold, legalHoldInput, legalHoldPage, legalHolds, previewBulk, releaseLegalHold, rollbackBulkJob, retentionPolicies, retentionPolicy, retentionPolicyInput, retentionPolicyPage, retentionPolicyPatch, updateBulkJob, updateComplianceRequest, updateRetentionPolicy, updateWebhookDelivery, updateWebhookSubscription, uploadBulkInput, webhookDelivery, webhookDeliveryInput, webhookDeliveryPage, webhookDeliveryPatch, webhookDeliveries, webhookSubscription, webhookSubscriptionInput, webhookSubscriptionPage, webhookSubscriptionPatch, webhookSubscriptions } from "./integrations.js";
import { notification, notificationPage, notificationPatch, notifications, updateNotification } from "./notifications.js";
import { cancelWorkflowInstance, createWorkflowDefinition, createWorkflowDelegation, createWorkflowInstance, createWorkflowTask, deleteWorkflowDefinition, definitionInput, definitionPage, definitionPatch, delegationInput, delegationPage, instanceInput, instancePage, instancePatch, revokeWorkflowDelegation, taskInput, taskPage, taskPatch, updateWorkflowDefinition, updateWorkflowTask, workflowDefinition, workflowDefinitions, workflowDelegations, workflowInstance, workflowInstances, workflowTask, workflowTasks } from "./workflows.js";
import {
  attendanceInput, attendancePage, attendancePatch, attendances, authorize, catalog, contracts,
  createAttendance, createCatalogEntry, createContract, createEmployee, createMembership, employee,
  employeePage, employees, contractInput, contractPage, contractPatch, id, idempotencyKey,
  leaveInput, leavePage, leavePatch, leaveRequests, createLeaveRequest, dependentInput, dependentPage,
  dependentPatch, dependents, createDependent, membershipInput, membershipPatch, memberships,
  namedRecord, namedRecordPatch, newEmployee, employeePatch, organizationPatch, page, type Access,
  updateAttendance, updateContract, updateDependent, updateEmployee, updateLeaveRequest, updateMembership,
  updateCatalogEntry, catalogEntry, organization, updateOrganization, membership, contract, attendance, leaveRequest, dependent,
  deleteOrganization, deleteCatalogEntry, deleteEmployee, deleteMembership, deleteContract, deleteAttendance,
  deleteLeaveRequest, deleteDependent,
  workforceSummary
} from "./workforce.js";

export function buildApp(db: PrismaClient, authenticate: Authenticate) {
  const app = Fastify({
    logger: true, logController: new Fastify.LogController({ disableRequestLogging: true }),
    bodyLimit: 32 * 1024,
    requestIdHeader: false, genReqId: () => randomUUID()
  });
  app.addContentTypeParser("application/octet-stream", { parseAs: "buffer" }, (_request, body, done) => done(null, body));
  app.addContentTypeParser("text/csv", { parseAs: "buffer" }, (_request, body, done) => done(null, body));
  app.register(rateLimit, {
    global: true,
    max: 120,
    timeWindow: "1 minute",
    errorResponseBuilder: (_request, context) => ({
      statusCode: 429,
      error: "Too Many Requests",
      message: `Rate limit exceeded, retry in ${context.after}`
    })
  });
  app.addHook("onRequest", async (request, reply) => {
    reply.header("X-Correlation-Id", request.id).header("Cache-Control", "no-store");
  });
  app.addHook("onResponse", async (request, reply) => {
    request.log.info({ route: request.routeOptions.url, method: request.method, status: reply.statusCode });
  });
  app.addHook("onClose", async () => db.$disconnect());
  app.setErrorHandler((error, request, reply) => {
    const failure = publicError(error);
    if (failure.status === 401) reply.header("WWW-Authenticate", "Bearer");
    if (failure.status >= 500) request.log.error({ code: failure.code });
    return reply.code(failure.status).send({ error: failure.code, correlationId: request.id });
  });
  app.setNotFoundHandler(() => { throw new ApiError(404, "not_found"); });

  const catalogs = ["establishments", "departments", "positions"] as const;
  app.get("/health", async () => ({ service: "siper-workforce-service", status: "ok", version: "0.1.0" }));
  app.get("/health/ready", async (_request, reply) => {
    try {
      await db.$queryRaw(Prisma.sql`SELECT 1`);
      return { service: "siper-workforce-service", status: "ok" };
    } catch {
      return reply.code(503).send({ service: "siper-workforce-service", status: "not_ready" });
    }
  });
  app.get("/api/v1", async () => ({
    name: "SIPER Workforce API", version: "v1", resources: ["organization", ...catalogs, "employees", "memberships", "contracts", "attendance", "leave-requests", "dependents", "recruiting/requisitions", "recruiting/candidates", "recruiting/applications", "onboarding/cases", "onboarding/tasks", "documents", "offboarding/cases", "offboarding/tasks", "time-entries", "time-summaries", "leave-policies", "leave-balances", "leave-accrual-runs", "holiday-calendars", "work-schedules", "work-schedule-assignments", "work-shifts", "work-shift-assignments", "overtime-rules", "telework-policies", "telework-declarations", "performance-goals", "performance-reviews", "training-courses", "training-sessions", "training-enrollments", "training-certifications", "expense-reports", "workforce-plans", "succession-plans", "travel-requests", "payroll-configurations", "compensation-records", "payroll-periods", "payroll-inputs", "payroll-results", "payslip-metadata", "payroll-transfers", "payroll-settlements", "bulk-jobs", "webhook-subscriptions", "webhook-deliveries", "retention-policies", "legal-holds", "compliance-requests", "workflows/definitions", "workflows/instances", "workflows/delegations", "notifications", "reports"]
  }));

  app.post("/api/v1/auth/login", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (request, reply) => {
    const body = request.body as { email?: unknown; password?: unknown };
    if (typeof body?.email !== "string" || typeof body?.password !== "string") {
      throw new ApiError(400, "invalid_request");
    }
    try {
      const result = await loginLocal(db, body.email, body.password);
      await recordAuthAudit(db, "login", request.id, result.account.id, "SUCCEEDED");
      return reply.send(result);
    } catch (error) {
      await recordAuthAudit(db, "login", request.id, undefined, "FAILED", { email: body.email.trim().toLowerCase() });
      throw error;
    }
  });
  app.post("/api/v1/auth/logout", async request => {
    const principal = await authenticate(request.headers.authorization);
    await revokeLocalSession(db, request.headers.authorization);
    await recordAuthAudit(db, "logout", request.id, principal.subject);
    return { ok: true };
  });
  app.get("/api/v1/auth/me", async request => {
    const principal = await authenticate(request.headers.authorization);
    const account = await db.localAccount.findUnique({ where: { id: principal.subject }, select: { id: true, email: true, displayName: true, kind: true, active: true, createdAt: true } });
    if (!account || !account.active) throw new ApiError(401, "unauthorized");
    return { ...account, createdAt: account.createdAt.toISOString() };
  });
  app.post("/api/v1/auth/password", async request => {
    const principal = await authenticate(request.headers.authorization);
    const body = request.body as { currentPassword?: unknown; newPassword?: unknown };
    if (typeof body?.currentPassword !== "string" || typeof body?.newPassword !== "string") throw new ApiError(400, "invalid_request");
    await changeLocalPassword(db, principal.subject, body.currentPassword, body.newPassword);
    await recordAuthAudit(db, "password_change", request.id, principal.subject);
    return { ok: true, sessionsRevoked: true };
  });
  app.post("/api/v1/auth/sessions/revoke-all", async request => {
    const principal = await authenticate(request.headers.authorization);
    await revokeAllLocalSessions(db, principal.subject);
    await recordAuthAudit(db, "sessions_revoke_all", request.id, principal.subject);
    return { ok: true };
  });
  app.post("/api/v1/auth/accounts", async (request, reply) => {
    const principal = await authenticate(request.headers.authorization);
    const organizationId = id.parse(request.headers["x-tenant-id"]);
    const body = request.body as Record<string, unknown>;
    if (typeof body?.email !== "string" || typeof body?.displayName !== "string" || typeof body?.password !== "string") throw new ApiError(400, "invalid_request");
    const emailValue = body.email;
    const passwordValue = body.password;
    const displayNameValue = body.displayName;
    const { password: _password, displayName: _displayName, ...membershipBody } = body;
    const membershipInputValue = membershipInput.parse(membershipBody);
    const passwordHash = await hashPassword(passwordValue);
    const operationKey = idempotencyKey.parse(request.headers["idempotency-key"]);
    const requestHash = createHash("sha256").update(JSON.stringify(body)).digest("hex");
    const result = await db.$transaction(async tx => {
      const access = await authorize(tx, principal, organizationId, "hr:admin");
      const email = emailValue.trim().toLowerCase();
      const resourceId = randomUUID();
      const receipt = await tx.creationReceipt.createMany({ data: [{ organizationId, membershipId: access.membershipId, operation: "auth-accounts", key: operationKey, requestHash, resourceId }], skipDuplicates: true });
      if (!receipt.count) {
        const previous = await tx.creationReceipt.findUniqueOrThrow({ where: { organizationId_membershipId_operation_key: { organizationId, membershipId: access.membershipId, operation: "auth-accounts", key: operationKey } } });
        if (previous.requestHash !== requestHash) throw new ApiError(409, "idempotency_conflict");
        const existingAccount = await tx.localAccount.findUniqueOrThrow({ where: { id: previous.resourceId }, select: { id: true, email: true, displayName: true, kind: true, createdAt: true, identity: { select: { id: true } } } });
        const existingMembership = await tx.membership.findUniqueOrThrow({ where: { organizationId_identityId: { organizationId, identityId: existingAccount.identity!.id } }, select: { id: true, active: true, allEstablishments: true, employeeId: true, permissions: true, grants: { select: { establishmentId: true } } } });
        return { account: { id: existingAccount.id, email: existingAccount.email, displayName: existingAccount.displayName, kind: existingAccount.kind }, membership: { id: existingMembership.id } };
      }
      const existing = await tx.localAccount.findUnique({ where: { email }, select: { id: true } });
      if (existing) throw new ApiError(409, "account_exists");
      const account = await createLocalAccountRecord(tx, { id: resourceId, email, displayName: displayNameValue, kind: membershipInputValue.kind }, passwordHash);
      const membership = await createMembership(tx, access, operationKey, membershipInputValue);
      await recordAuthAudit(tx, "account_create", request.id, account.account.id, "SUCCEEDED", { organizationId });
      return { account: { id: account.account.id, email: account.account.email, displayName: account.account.displayName, kind: account.account.kind }, membership };
    });
    return reply.code(201).send(result);
  });
  app.get("/api/v1/auth/accounts", async request => {
    const principal = await authenticate(request.headers.authorization);
    const organizationId = id.parse(request.headers["x-tenant-id"]);
    return db.$transaction(async tx => {
      await authorize(tx, principal, organizationId, "hr:admin");
      const memberships = await tx.membership.findMany({ where: { organizationId }, select: { id: true, active: true, permissions: true, identity: { select: { account: { select: { id: true, email: true, displayName: true, kind: true, active: true, createdAt: true } } } } }, orderBy: { id: "asc" } });
      const seen = new Set<string>();
      return { items: memberships.flatMap(row => row.identity.account && !seen.has(row.identity.account.id) ? (seen.add(row.identity.account.id), [{ ...row.identity.account, createdAt: row.identity.account.createdAt.toISOString(), membershipId: row.id, membershipActive: row.active, permissions: row.permissions }]) : []), nextCursor: null };
    });
  });
  app.patch<{ Params: { id: string } }>("/api/v1/auth/accounts/:id", async request => {
    const principal = await authenticate(request.headers.authorization);
    const organizationId = id.parse(request.headers["x-tenant-id"]);
    const accountId = id.parse(request.params.id);
    const body = request.body as { email?: unknown; displayName?: unknown; active?: unknown };
    if (body?.email === undefined && body?.displayName === undefined && body?.active === undefined) throw new ApiError(400, "invalid_request");
    const emailValue = typeof body?.email === "string" ? body.email : undefined;
    const displayNameValue = typeof body?.displayName === "string" ? body.displayName : undefined;
    if (body?.email !== undefined) { if (emailValue === undefined) throw new ApiError(400, "invalid_email"); validateEmail(emailValue.trim()); }
    if (body?.displayName !== undefined && (displayNameValue === undefined || displayNameValue.trim().length < 1 || displayNameValue.trim().length > 160)) throw new ApiError(400, "invalid_display_name");
    if (body?.active !== undefined && typeof body.active !== "boolean") throw new ApiError(400, "invalid_request");
    return db.$transaction(async tx => {
      await authorize(tx, principal, organizationId, "hr:admin");
      const member = await tx.membership.findFirst({ where: { organizationId, identity: { accountId } }, select: { identity: { select: { id: true } } } });
      if (!member) throw new ApiError(404, "not_found");
      const account = await tx.localAccount.update({ where: { id: accountId }, data: { email: emailValue === undefined ? undefined : emailValue.trim().toLowerCase(), displayName: displayNameValue === undefined ? undefined : displayNameValue.trim(), active: body.active as boolean | undefined, identity: body.active === undefined ? undefined : { update: { active: body.active as boolean } } }, select: { id: true, email: true, displayName: true, kind: true, active: true, createdAt: true } });
      if (body.active === false) await tx.authSession.deleteMany({ where: { accountId } });
      await recordAuthAudit(tx, "account_update", request.id, accountId, "SUCCEEDED", { organizationId });
      return { ...account, createdAt: account.createdAt.toISOString() };
    });
  });
  app.post<{ Params: { id: string } }>("/api/v1/auth/accounts/:id/reset-password", async request => {
    const principal = await authenticate(request.headers.authorization);
    const organizationId = id.parse(request.headers["x-tenant-id"]);
    const accountId = id.parse(request.params.id);
    const body = request.body as { password?: unknown };
    if (typeof body?.password !== "string") throw new ApiError(400, "invalid_request");
    const passwordHash = await hashPassword(body.password);
    return db.$transaction(async tx => {
      await authorize(tx, principal, organizationId, "hr:admin");
      const member = await tx.membership.findFirst({ where: { organizationId, identity: { accountId } }, select: { id: true } });
      if (!member) throw new ApiError(404, "not_found");
      await tx.localAccount.update({ where: { id: accountId }, data: { passwordHash, failedLoginCount: 0, lockedUntil: null } });
      await tx.authSession.deleteMany({ where: { accountId } });
      await recordAuthAudit(tx, "password_reset", request.id, accountId, "SUCCEEDED", { organizationId });
      return { ok: true, sessionsRevoked: true };
    });
  });
  app.get<{ Params: { id: string } }>("/api/v1/auth/accounts/:id/sessions", async request => {
    const principal = await authenticate(request.headers.authorization);
    const organizationId = id.parse(request.headers["x-tenant-id"]);
    const accountId = id.parse(request.params.id);
    return db.$transaction(async tx => {
      await authorize(tx, principal, organizationId, "hr:admin");
      const member = await tx.membership.findFirst({ where: { organizationId, identity: { accountId } }, select: { id: true } });
      if (!member) throw new ApiError(404, "not_found");
      const sessions = await tx.authSession.findMany({ where: { accountId }, select: { id: true, createdAt: true, lastUsedAt: true, expiresAt: true }, orderBy: { createdAt: "desc" } });
      return { items: sessions.map(session => ({ ...session, createdAt: session.createdAt.toISOString(), lastUsedAt: session.lastUsedAt?.toISOString() ?? null, expiresAt: session.expiresAt.toISOString() })), nextCursor: null };
    });
  });
  app.delete<{ Params: { id: string; sessionId: string } }>("/api/v1/auth/accounts/:id/sessions/:sessionId", async request => {
    const principal = await authenticate(request.headers.authorization);
    const organizationId = id.parse(request.headers["x-tenant-id"]);
    const accountId = id.parse(request.params.id);
    const sessionId = id.parse(request.params.sessionId);
    return db.$transaction(async tx => {
      await authorize(tx, principal, organizationId, "hr:admin");
      const member = await tx.membership.findFirst({ where: { organizationId, identity: { accountId } }, select: { id: true } });
      if (!member) throw new ApiError(404, "not_found");
      const deleted = await tx.authSession.deleteMany({ where: { id: sessionId, accountId } });
      if (!deleted.count) throw new ApiError(404, "not_found");
      await recordAuthAudit(tx, "session_revoke", request.id, accountId, "SUCCEEDED", { organizationId, sessionId });
      return { ok: true };
    });
  });

  async function scoped<T>(request: FastifyRequest, permission: string,
    run: (tx: Prisma.TransactionClient, access: Access) => Promise<T>) {
    const principal = await authenticate(request.headers.authorization);
    const organizationId = id.parse(request.headers["x-tenant-id"]);
    return db.$transaction(async tx => {
      const access = await authorize(tx, principal, organizationId, permission);
      const result = await run(tx, access);
      if (request.method !== "GET") {
        const route = request.routeOptions.url ?? request.url.split("?")[0];
        const resourceType = route.split("/")[3] ?? "unknown";
        const resourceId = result && typeof result === "object" && "id" in result
          && typeof result.id === "string" ? result.id : null;
        await recordMutation(tx, {
          principal,
          organizationId,
          membershipId: access.membershipId,
          correlationId: request.id,
          action: request.method.toLowerCase(),
          resourceType,
          resourceId,
          metadata: { route }
        });
      }
      return result;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }

  for (const kind of catalogs) {
    app.get("/api/v1/" + kind, request =>
      scoped(request, "hr:organization:read", (tx, access) =>
        catalog(tx, access, kind, page.parse(request.query))));
    app.post("/api/v1/" + kind, async (request, reply) => {
      const created = await scoped(request, "hr:organization:write", (tx, access) =>
        createCatalogEntry(tx, access, kind, idempotencyKey.parse(request.headers["idempotency-key"]),
          namedRecord.parse(request.body)));
      return reply.code(201).send(created);
    });
    app.patch<{ Params: { id: string } }>("/api/v1/" + kind + "/:id", request =>
      scoped(request, "hr:organization:write", (tx, access) =>
        updateCatalogEntry(tx, access, kind, id.parse(request.params.id), namedRecordPatch.parse(request.body))));
    app.get<{ Params: { id: string } }>("/api/v1/" + kind + "/:id", request =>
      scoped(request, "hr:organization:read", (tx, access) =>
        catalogEntry(tx, access, kind, id.parse(request.params.id))));
    app.delete<{ Params: { id: string } }>("/api/v1/" + kind + "/:id", request =>
      scoped(request, "hr:organization:write", (tx, access) =>
        deleteCatalogEntry(tx, access, kind, id.parse(request.params.id))));
  }

  app.get("/api/v1/organization", request => scoped(request, "hr:organization:read",
    (tx, access) => organization(tx, access)));
  app.patch("/api/v1/organization", request => scoped(request, "hr:organization:write",
    (tx, access) => updateOrganization(tx, access, organizationPatch.parse(request.body))));
  app.delete("/api/v1/organization", request => scoped(request, "hr:organization:write",
    (tx, access) => deleteOrganization(tx, access)));

  app.get("/api/v1/employees", request => scoped(request, "hr:employees:read",
    (tx, access) => employees(tx, access, employeePage.parse(request.query))));
  app.get<{ Params: { id: string } }>("/api/v1/employees/:id", request =>
    scoped(request, "hr:employees:read", (tx, access) => employee(tx, access, id.parse(request.params.id))));
  app.post("/api/v1/employees", async (request, reply) => {
    const created = await scoped(request, "hr:employees:write", (tx, access) =>
      createEmployee(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]),
        newEmployee.parse(request.body)));
    return reply.code(201).header("Location", "/api/v1/employees/" + created.id).send(created);
  });
  app.patch<{ Params: { id: string } }>("/api/v1/employees/:id", request =>
    scoped(request, "hr:employees:write", (tx, access) =>
      updateEmployee(tx, access, id.parse(request.params.id), employeePatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/employees/:id", request =>
    scoped(request, "hr:employees:write", (tx, access) =>
      deleteEmployee(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/memberships", request => scoped(request, "hr:admin",
    (tx, access) => memberships(tx, access, page.parse(request.query))));
  app.post("/api/v1/memberships", async (request, reply) => {
    const created = await scoped(request, "hr:admin", (tx, access) =>
      createMembership(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]),
        membershipInput.parse(request.body)));
    return reply.code(201).header("Location", "/api/v1/memberships/" + created.id).send(created);
  });
  app.get<{ Params: { id: string } }>("/api/v1/memberships/:id", request =>
    scoped(request, "hr:admin", (tx, access) => membership(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/memberships/:id", request =>
    scoped(request, "hr:admin", (tx, access) =>
      updateMembership(tx, access, id.parse(request.params.id), membershipPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/memberships/:id", request =>
    scoped(request, "hr:admin", (tx, access) =>
      deleteMembership(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/contracts", request => scoped(request, "hr:contracts:read",
    (tx, access) => contracts(tx, access, contractPage.parse(request.query))));
  app.get<{ Params: { id: string } }>("/api/v1/contracts/:id", request =>
    scoped(request, "hr:contracts:read", (tx, access) => contract(tx, access, id.parse(request.params.id))));
  app.post("/api/v1/contracts", async (request, reply) => {
    const created = await scoped(request, "hr:contracts:write", (tx, access) =>
      createContract(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]),
        contractInput.parse(request.body)));
    return reply.code(201).header("Location", "/api/v1/contracts/" + created.id).send(created);
  });
  app.patch<{ Params: { id: string } }>("/api/v1/contracts/:id", request =>
    scoped(request, "hr:contracts:write", (tx, access) =>
      updateContract(tx, access, id.parse(request.params.id), contractPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/contracts/:id", request =>
    scoped(request, "hr:contracts:write", (tx, access) =>
      deleteContract(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/attendance", request => scoped(request, "hr:attendance:read",
    (tx, access) => attendances(tx, access, attendancePage.parse(request.query))));
  app.get<{ Params: { id: string } }>("/api/v1/attendance/:id", request =>
    scoped(request, "hr:attendance:read", (tx, access) => attendance(tx, access, id.parse(request.params.id))));
  app.post("/api/v1/attendance", async (request, reply) => {
    const created = await scoped(request, "hr:attendance:write", (tx, access) =>
      createAttendance(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]),
        attendanceInput.parse(request.body)));
    return reply.code(201).header("Location", "/api/v1/attendance/" + created.id).send(created);
  });
  app.patch<{ Params: { id: string } }>("/api/v1/attendance/:id", request =>
    scoped(request, "hr:attendance:write", (tx, access) =>
      updateAttendance(tx, access, id.parse(request.params.id), attendancePatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/attendance/:id", request =>
    scoped(request, "hr:attendance:write", (tx, access) =>
      deleteAttendance(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/leave-requests", request => scoped(request, "hr:leave:read",
    (tx, access) => leaveRequests(tx, access, leavePage.parse(request.query))));
  app.get<{ Params: { id: string } }>("/api/v1/leave-requests/:id", request =>
    scoped(request, "hr:leave:read", (tx, access) => leaveRequest(tx, access, id.parse(request.params.id))));
  app.post("/api/v1/leave-requests", async (request, reply) => {
    const created = await scoped(request, "hr:leave:write", (tx, access) =>
      createLeaveRequest(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]),
        leaveInput.parse(request.body)));
    return reply.code(201).header("Location", "/api/v1/leave-requests/" + created.id).send(created);
  });
  app.patch<{ Params: { id: string } }>("/api/v1/leave-requests/:id", request =>
    scoped(request, "hr:leave:write", (tx, access) =>
      updateLeaveRequest(tx, access, id.parse(request.params.id), leavePatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/leave-requests/:id", request =>
    scoped(request, "hr:leave:write", (tx, access) =>
      deleteLeaveRequest(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/dependents", request => scoped(request, "hr:dependents:read",
    (tx, access) => dependents(tx, access, dependentPage.parse(request.query))));
  app.get<{ Params: { id: string } }>("/api/v1/dependents/:id", request =>
    scoped(request, "hr:dependents:read", (tx, access) => dependent(tx, access, id.parse(request.params.id))));
  app.post("/api/v1/dependents", async (request, reply) => {
    const created = await scoped(request, "hr:dependents:write", (tx, access) =>
      createDependent(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]),
        dependentInput.parse(request.body)));
    return reply.code(201).header("Location", "/api/v1/dependents/" + created.id).send(created);
  });
  app.patch<{ Params: { id: string } }>("/api/v1/dependents/:id", request =>
    scoped(request, "hr:dependents:write", (tx, access) =>
      updateDependent(tx, access, id.parse(request.params.id), dependentPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/dependents/:id", request =>
    scoped(request, "hr:dependents:write", (tx, access) =>
      deleteDependent(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/reports/workforce-summary", request => scoped(request, "hr:reports:read",
    (tx, access) => workforceSummary(tx, access)));

  app.get("/api/v1/recruiting/requisitions", request => scoped(request, "hr:recruiting:read", (tx, access) => requisitions(tx, access, requisitionPage.parse(request.query))));
  app.post("/api/v1/recruiting/requisitions", async (request, reply) => { const created = await scoped(request, "hr:recruiting:write", (tx, access) => createRequisition(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), requisitionInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/recruiting/requisitions/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/recruiting/requisitions/:id", request => scoped(request, "hr:recruiting:read", (tx, access) => requisition(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/recruiting/requisitions/:id", request => scoped(request, "hr:recruiting:write", (tx, access) => updateRequisition(tx, access, id.parse(request.params.id), requisitionPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/recruiting/requisitions/:id", request => scoped(request, "hr:recruiting:write", (tx, access) => deleteRequisition(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/recruiting/candidates", request => scoped(request, "hr:recruiting:read", (tx, access) => candidates(tx, access, candidatePage.parse(request.query))));
  app.post("/api/v1/recruiting/candidates", async (request, reply) => { const created = await scoped(request, "hr:recruiting:write", (tx, access) => createCandidate(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), candidateInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/recruiting/candidates/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/recruiting/candidates/:id", request => scoped(request, "hr:recruiting:read", (tx, access) => candidate(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/recruiting/candidates/:id", request => scoped(request, "hr:recruiting:write", (tx, access) => updateCandidate(tx, access, id.parse(request.params.id), candidatePatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/recruiting/candidates/:id", request => scoped(request, "hr:recruiting:write", (tx, access) => deleteCandidate(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/recruiting/applications", request => scoped(request, "hr:recruiting:read", (tx, access) => applications(tx, access, applicationPage.parse(request.query))));
  app.post("/api/v1/recruiting/applications", async (request, reply) => { const created = await scoped(request, "hr:recruiting:write", (tx, access) => createApplication(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), applicationInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/recruiting/applications/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/recruiting/applications/:id", request => scoped(request, "hr:recruiting:read", (tx, access) => application(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/recruiting/applications/:id", request => scoped(request, "hr:recruiting:write", (tx, access) => updateApplication(tx, access, id.parse(request.params.id), applicationPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/recruiting/applications/:id", request => scoped(request, "hr:recruiting:write", (tx, access) => deleteApplication(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/onboarding/cases", request => scoped(request, "hr:onboarding:read", (tx, access) => cases(tx, access, onboardingCasePage.parse(request.query))));
  app.post("/api/v1/onboarding/cases", async (request, reply) => { const created = await scoped(request, "hr:onboarding:write", (tx, access) => createCase(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), onboardingCaseInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/onboarding/cases/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/onboarding/cases/:id", request => scoped(request, "hr:onboarding:read", (tx, access) => onboardingCase(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/onboarding/cases/:id", request => scoped(request, "hr:onboarding:write", (tx, access) => updateCase(tx, access, id.parse(request.params.id), onboardingCasePatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/onboarding/cases/:id", request => scoped(request, "hr:onboarding:write", (tx, access) => deleteCase(tx, access, id.parse(request.params.id))));
  app.get<{ Params: { id: string } }>("/api/v1/onboarding/cases/:id/tasks", request => scoped(request, "hr:onboarding:read", (tx, access) => tasks(tx, access, id.parse(request.params.id), onboardingTaskPage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/onboarding/cases/:id/tasks", async (request, reply) => { const created = await scoped(request, "hr:onboarding:write", (tx, access) => createTask(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), onboardingTaskInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/onboarding/tasks/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/onboarding/tasks/:id", request => scoped(request, "hr:onboarding:read", (tx, access) => task(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/onboarding/tasks/:id", request => scoped(request, "hr:onboarding:write", (tx, access) => updateTask(tx, access, id.parse(request.params.id), onboardingTaskPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/onboarding/tasks/:id", request => scoped(request, "hr:onboarding:write", (tx, access) => deleteTask(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/documents", request => scoped(request, "hr:documents:read", (tx, access) => documents(tx, access, documentPage.parse(request.query))));
  app.post("/api/v1/documents", async (request, reply) => { const created = await scoped(request, "hr:documents:write", (tx, access) => createDocument(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), documentInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/documents/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/documents/:id", request => scoped(request, "hr:documents:read", (tx, access) => document(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/documents/:id", request => scoped(request, "hr:documents:write", (tx, access) => updateDocument(tx, access, id.parse(request.params.id), documentPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/documents/:id", request => scoped(request, "hr:documents:write", (tx, access) => deleteDocument(tx, access, id.parse(request.params.id))));
  app.put<{ Params: { id: string }; Body: Buffer }>("/api/v1/documents/:id/content", { bodyLimit: 50 * 1024 * 1024 }, async (request, reply) => {
    const contentType = typeof request.headers["x-siper-content-type"] === "string"
      ? request.headers["x-siper-content-type"] : "application/octet-stream";
    const result = await scoped(request, "hr:documents:write", (tx, access) => uploadDocumentContent(tx, access, id.parse(request.params.id), request.body, contentType));
    return reply.send(result);
  });
  app.get<{ Params: { id: string } }>("/api/v1/documents/:id/content", async (request, reply) => {
    const result = await scoped(request, "hr:documents:read", (tx, access) => downloadDocumentContent(tx, access, id.parse(request.params.id)));
    return reply.type(result.contentType).send(result.body);
  });
  app.get("/api/v1/offboarding/cases", request => scoped(request, "hr:offboarding:read", (tx, access) => offboardingCases(tx, access, offboardingCasePage.parse(request.query))));
  app.post("/api/v1/offboarding/cases", async (request, reply) => { const created = await scoped(request, "hr:offboarding:write", (tx, access) => createOffboardingCase(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), offboardingCaseInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/offboarding/cases/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/offboarding/cases/:id", request => scoped(request, "hr:offboarding:read", (tx, access) => offboardingCase(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/offboarding/cases/:id", request => scoped(request, "hr:offboarding:write", (tx, access) => updateOffboardingCase(tx, access, id.parse(request.params.id), offboardingCasePatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/offboarding/cases/:id", request => scoped(request, "hr:offboarding:write", (tx, access) => deleteOffboardingCase(tx, access, id.parse(request.params.id))));
  app.get<{ Params: { id: string } }>("/api/v1/offboarding/cases/:id/tasks", request => scoped(request, "hr:offboarding:read", (tx, access) => offboardingTasks(tx, access, id.parse(request.params.id), offboardingTaskPage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/offboarding/cases/:id/tasks", async (request, reply) => { const created = await scoped(request, "hr:offboarding:write", (tx, access) => createOffboardingTask(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), offboardingTaskInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/offboarding/tasks/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/offboarding/tasks/:id", request => scoped(request, "hr:offboarding:read", (tx, access) => offboardingTask(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/offboarding/tasks/:id", request => scoped(request, "hr:offboarding:write", (tx, access) => updateOffboardingTask(tx, access, id.parse(request.params.id), offboardingTaskPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/offboarding/tasks/:id", request => scoped(request, "hr:offboarding:write", (tx, access) => deleteOffboardingTask(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/time-entries", request => scoped(request, "hr:time:read", (tx, access) => timeEntries(tx, access, timeEntryPage.parse(request.query))));
  app.post("/api/v1/time-entries", async (request, reply) => { const created = await scoped(request, "hr:time:write", (tx, access) => createTimeEntry(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), timeEntryInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/time-entries/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/time-entries/:id", request => scoped(request, "hr:time:read", (tx, access) => timeEntry(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/time-entries/:id", request => scoped(request, "hr:time:write", (tx, access) => updateTimeEntry(tx, access, id.parse(request.params.id), timeEntryPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/time-entries/:id", request => scoped(request, "hr:time:write", (tx, access) => deleteTimeEntry(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/leave-policies", request => scoped(request, "hr:leave:read", (tx, access) => policies(tx, access, policyPage.parse(request.query))));
  app.post("/api/v1/leave-policies", async (request, reply) => { const created = await scoped(request, "hr:leave:write", (tx, access) => createPolicy(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), policyInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/leave-policies/:id", request => scoped(request, "hr:leave:read", (tx, access) => policy(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/leave-policies/:id", request => scoped(request, "hr:leave:write", (tx, access) => updatePolicy(tx, access, id.parse(request.params.id), policyPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/leave-policies/:id", request => scoped(request, "hr:leave:write", (tx, access) => deletePolicy(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/leave-balances", request => scoped(request, "hr:leave:read", (tx, access) => balances(tx, access, balancePage.parse(request.query))));
  app.post("/api/v1/leave-balances", async (request, reply) => { const created = await scoped(request, "hr:leave:write", (tx, access) => createBalance(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), balanceInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/leave-balances/:id", request => scoped(request, "hr:leave:read", (tx, access) => balance(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/leave-balances/:id", request => scoped(request, "hr:leave:write", (tx, access) => updateBalance(tx, access, id.parse(request.params.id), balancePatch.parse(request.body))));
  app.get("/api/v1/leave-accrual-runs", request => scoped(request, "hr:leave:read", (tx, access) => accrualRuns(tx, access, accrualRunPage.parse(request.query))));
  app.post("/api/v1/leave-accrual-runs", async (request, reply) => { const created = await scoped(request, "hr:leave:write", (tx, access) => createAccrualRun(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), accrualRunInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/leave-accrual-runs/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/leave-accrual-runs/:id", request => scoped(request, "hr:leave:read", (tx, access) => accrualRun(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/work-shifts", request => scoped(request, "hr:time:read", (tx, access) => shifts(tx, access, shiftPage.parse(request.query))));
  app.post("/api/v1/work-shifts", async (request, reply) => { const created = await scoped(request, "hr:time:write", (tx, access) => createShift(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), shiftInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/work-shifts/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/work-shifts/:id", request => scoped(request, "hr:time:read", (tx, access) => shift(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/work-shifts/:id", request => scoped(request, "hr:time:write", (tx, access) => updateShift(tx, access, id.parse(request.params.id), shiftPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/work-shifts/:id", request => scoped(request, "hr:time:write", (tx, access) => deleteShift(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/work-shift-assignments", request => scoped(request, "hr:time:read", (tx, access) => shiftAssignments(tx, access, shiftAssignmentPage.parse(request.query))));
  app.post("/api/v1/work-shift-assignments", async (request, reply) => { const created = await scoped(request, "hr:time:write", (tx, access) => createShiftAssignment(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), shiftAssignmentInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/work-shift-assignments/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/work-shift-assignments/:id", request => scoped(request, "hr:time:read", (tx, access) => shiftAssignment(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/work-shift-assignments/:id", request => scoped(request, "hr:time:write", (tx, access) => updateShiftAssignment(tx, access, id.parse(request.params.id), shiftAssignmentPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/work-shift-assignments/:id", request => scoped(request, "hr:time:write", (tx, access) => deleteShiftAssignment(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/performance-goals", request => scoped(request, "hr:performance:read", (tx, access) => goals(tx, access, goalPage.parse(request.query))));
  app.post("/api/v1/performance-goals", async (request, reply) => { const created = await scoped(request, "hr:performance:write", (tx, access) => createGoal(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), goalInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/performance-goals/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/performance-goals/:id", request => scoped(request, "hr:performance:read", (tx, access) => goal(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/performance-goals/:id", request => scoped(request, "hr:performance:write", (tx, access) => updateGoal(tx, access, id.parse(request.params.id), goalPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/performance-goals/:id", request => scoped(request, "hr:performance:write", (tx, access) => deleteGoal(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/performance-reviews", request => scoped(request, "hr:performance:read", (tx, access) => reviews(tx, access, reviewPage.parse(request.query))));
  app.post("/api/v1/performance-reviews", async (request, reply) => { const created = await scoped(request, "hr:performance:write", (tx, access) => createReview(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), reviewInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/performance-reviews/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/performance-reviews/:id", request => scoped(request, "hr:performance:read", (tx, access) => review(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/performance-reviews/:id", request => scoped(request, "hr:performance:write", (tx, access) => updateReview(tx, access, id.parse(request.params.id), reviewPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/performance-reviews/:id", request => scoped(request, "hr:performance:write", (tx, access) => deleteReview(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/training-courses", request => scoped(request, "hr:training:read", (tx, access) => courses(tx, access, coursePage.parse(request.query))));
  app.post("/api/v1/training-courses", async (request, reply) => { const created = await scoped(request, "hr:training:write", (tx, access) => createCourse(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), courseInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/training-courses/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/training-courses/:id", request => scoped(request, "hr:training:read", (tx, access) => course(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/training-courses/:id", request => scoped(request, "hr:training:write", (tx, access) => updateCourse(tx, access, id.parse(request.params.id), coursePatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/training-courses/:id", request => scoped(request, "hr:training:write", (tx, access) => deleteCourse(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/training-sessions", request => scoped(request, "hr:training:read", (tx, access) => sessions(tx, access, sessionPage.parse(request.query))));
  app.post("/api/v1/training-sessions", async (request, reply) => { const created = await scoped(request, "hr:training:write", (tx, access) => createSession(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), sessionInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/training-sessions/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/training-sessions/:id", request => scoped(request, "hr:training:read", (tx, access) => session(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/training-sessions/:id", request => scoped(request, "hr:training:write", (tx, access) => updateSession(tx, access, id.parse(request.params.id), sessionPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/training-sessions/:id", request => scoped(request, "hr:training:write", (tx, access) => deleteSession(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/training-enrollments", request => scoped(request, "hr:training:read", (tx, access) => enrollments(tx, access, enrollmentPage.parse(request.query))));
  app.post("/api/v1/training-enrollments", async (request, reply) => { const created = await scoped(request, "hr:training:write", (tx, access) => createEnrollment(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), enrollmentInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/training-enrollments/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/training-enrollments/:id", request => scoped(request, "hr:training:read", (tx, access) => enrollment(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/training-enrollments/:id", request => scoped(request, "hr:training:write", (tx, access) => updateEnrollment(tx, access, id.parse(request.params.id), enrollmentPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/training-enrollments/:id", request => scoped(request, "hr:training:write", (tx, access) => deleteEnrollment(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/training-certifications", request => scoped(request, "hr:training:read", (tx, access) => certifications(tx, access, certificationPage.parse(request.query))));
  app.post("/api/v1/training-certifications", async (request, reply) => { const created = await scoped(request, "hr:training:write", (tx, access) => createCertification(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), certificationInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/training-certifications/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/training-certifications/:id", request => scoped(request, "hr:training:read", (tx, access) => certification(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/training-certifications/:id", request => scoped(request, "hr:training:write", (tx, access) => updateCertification(tx, access, id.parse(request.params.id), certificationPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/training-certifications/:id", request => scoped(request, "hr:training:write", (tx, access) => deleteCertification(tx, access, id.parse(request.params.id))));
  app.get<{ Params: { id: string } }>("/api/v1/training-certifications/:id/renewals", request => scoped(request, "hr:training:read", (tx, access) => renewals(tx, access, id.parse(request.params.id))));
  app.post<{ Params: { id: string } }>("/api/v1/training-certifications/:id/renewals", async (request, reply) => { const created = await scoped(request, "hr:training:write", (tx, access) => createRenewal(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), renewalInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/training-certifications/" + request.params.id + "/renewals/" + created.id).send(created); });
  app.get<{ Params: { id: string; renewalId: string } }>("/api/v1/training-certifications/:id/renewals/:renewalId", request => scoped(request, "hr:training:read", (tx, access) => renewal(tx, access, id.parse(request.params.id), id.parse(request.params.renewalId))));
  app.get("/api/v1/expense-reports", request => scoped(request, "hr:expenses:read", (tx, access) => reports(tx, access, reportPage.parse(request.query))));
  app.post("/api/v1/expense-reports", async (request, reply) => { const created = await scoped(request, "hr:expenses:write", (tx, access) => createReport(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), reportInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/expense-reports/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/expense-reports/:id", request => scoped(request, "hr:expenses:read", (tx, access) => report(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/expense-reports/:id", request => scoped(request, "hr:expenses:write", (tx, access) => updateReport(tx, access, id.parse(request.params.id), reportPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/expense-reports/:id", request => scoped(request, "hr:expenses:write", (tx, access) => deleteReport(tx, access, id.parse(request.params.id))));
  app.get<{ Params: { id: string } }>("/api/v1/expense-reports/:id/items", request => scoped(request, "hr:expenses:read", (tx, access) => items(tx, access, id.parse(request.params.id), itemPage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/expense-reports/:id/items", async (request, reply) => { const created = await scoped(request, "hr:expenses:write", (tx, access) => createItem(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), itemInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/expense-reports/" + request.params.id + "/items/" + created.id).send(created); });
  app.get<{ Params: { id: string; itemId: string } }>("/api/v1/expense-reports/:id/items/:itemId", request => scoped(request, "hr:expenses:read", (tx, access) => item(tx, access, id.parse(request.params.id), id.parse(request.params.itemId))));
  app.patch<{ Params: { id: string; itemId: string } }>("/api/v1/expense-reports/:id/items/:itemId", request => scoped(request, "hr:expenses:write", (tx, access) => updateItem(tx, access, id.parse(request.params.id), id.parse(request.params.itemId), itemPatch.parse(request.body))));
  app.delete<{ Params: { id: string; itemId: string } }>("/api/v1/expense-reports/:id/items/:itemId", request => scoped(request, "hr:expenses:write", (tx, access) => deleteItem(tx, access, id.parse(request.params.id), id.parse(request.params.itemId))));
  app.get("/api/v1/workforce-plans", request => scoped(request, "hr:planning:read", (tx, access) => plans(tx, access, planPage.parse(request.query))));
  app.post("/api/v1/workforce-plans", async (request, reply) => { const created = await scoped(request, "hr:planning:write", (tx, access) => createPlan(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), planInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/workforce-plans/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/workforce-plans/:id", request => scoped(request, "hr:planning:read", (tx, access) => plan(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/workforce-plans/:id", request => scoped(request, "hr:planning:write", (tx, access) => updatePlan(tx, access, id.parse(request.params.id), planPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/workforce-plans/:id", request => scoped(request, "hr:planning:write", (tx, access) => deletePlan(tx, access, id.parse(request.params.id))));
  app.get<{ Params: { id: string } }>("/api/v1/workforce-plans/:id/scenarios", request => scoped(request, "hr:planning:read", (tx, access) => scenarios(tx, access, id.parse(request.params.id), scenarioPage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/workforce-plans/:id/scenarios", async (request, reply) => { const created = await scoped(request, "hr:planning:write", (tx, access) => createScenario(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), scenarioInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string; scenarioId: string } }>("/api/v1/workforce-plans/:id/scenarios/:scenarioId", request => scoped(request, "hr:planning:read", (tx, access) => scenario(tx, access, id.parse(request.params.id), id.parse(request.params.scenarioId))));
  app.patch<{ Params: { id: string; scenarioId: string } }>("/api/v1/workforce-plans/:id/scenarios/:scenarioId", request => scoped(request, "hr:planning:write", (tx, access) => updateScenario(tx, access, id.parse(request.params.id), id.parse(request.params.scenarioId), scenarioPatch.parse(request.body))));
  app.get<{ Params: { id: string } }>("/api/v1/workforce-plans/:id/openings", request => scoped(request, "hr:planning:read", (tx, access) => openings(tx, access, id.parse(request.params.id), openingPage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/workforce-plans/:id/openings", async (request, reply) => { const created = await scoped(request, "hr:planning:write", (tx, access) => createOpening(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), openingInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/workforce-plans/" + request.params.id + "/openings/" + created.id).send(created); });
  app.get<{ Params: { id: string; openingId: string } }>("/api/v1/workforce-plans/:id/openings/:openingId", request => scoped(request, "hr:planning:read", (tx, access) => opening(tx, access, id.parse(request.params.id), id.parse(request.params.openingId))));
  app.patch<{ Params: { id: string; openingId: string } }>("/api/v1/workforce-plans/:id/openings/:openingId", request => scoped(request, "hr:planning:write", (tx, access) => updateOpening(tx, access, id.parse(request.params.id), id.parse(request.params.openingId), openingPatch.parse(request.body))));
  app.delete<{ Params: { id: string; openingId: string } }>("/api/v1/workforce-plans/:id/openings/:openingId", request => scoped(request, "hr:planning:write", (tx, access) => deleteOpening(tx, access, id.parse(request.params.id), id.parse(request.params.openingId))));
  app.get("/api/v1/succession-plans", request => scoped(request, "hr:planning:read", (tx, access) => successionPlans(tx, access, successionPage.parse(request.query))));
  app.post("/api/v1/succession-plans", async (request, reply) => { const created = await scoped(request, "hr:planning:write", (tx, access) => createSuccessionPlan(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), successionInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/succession-plans/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/succession-plans/:id", request => scoped(request, "hr:planning:read", (tx, access) => successionPlan(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/succession-plans/:id", request => scoped(request, "hr:planning:write", (tx, access) => updateSuccessionPlan(tx, access, id.parse(request.params.id), successionPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/succession-plans/:id", request => scoped(request, "hr:planning:write", (tx, access) => deleteSuccessionPlan(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/travel-requests", request => scoped(request, "hr:planning:read", (tx, access) => travelRequests(tx, access, travelPage.parse(request.query))));
  app.post("/api/v1/travel-requests", async (request, reply) => { const created = await scoped(request, "hr:planning:write", (tx, access) => createTravelRequest(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), travelInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/travel-requests/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/travel-requests/:id", request => scoped(request, "hr:planning:read", (tx, access) => travelRequest(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/travel-requests/:id", request => scoped(request, "hr:planning:write", (tx, access) => updateTravelRequest(tx, access, id.parse(request.params.id), travelPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/travel-requests/:id", request => scoped(request, "hr:planning:write", (tx, access) => deleteTravelRequest(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/payroll-configurations", request => scoped(request, "hr:payroll:read", (tx, access) => configurations(tx, access, configurationPage.parse(request.query))));
  app.post("/api/v1/payroll-configurations", async (request, reply) => { const created = await scoped(request, "hr:payroll:write", (tx, access) => createConfiguration(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), configurationInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/payroll-configurations/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/payroll-configurations/:id", request => scoped(request, "hr:payroll:read", (tx, access) => configuration(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/payroll-configurations/:id", request => scoped(request, "hr:payroll:write", (tx, access) => updateConfiguration(tx, access, id.parse(request.params.id), configurationPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/payroll-configurations/:id", request => scoped(request, "hr:payroll:write", (tx, access) => deleteConfiguration(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/compensation-records", request => scoped(request, "hr:payroll:read", (tx, access) => compensations(tx, access, compensationPage.parse(request.query))));
  app.post("/api/v1/compensation-records", async (request, reply) => { const created = await scoped(request, "hr:payroll:write", (tx, access) => createCompensation(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), compensationInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/compensation-records/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/compensation-records/:id", request => scoped(request, "hr:payroll:read", (tx, access) => compensation(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/compensation-records/:id", request => scoped(request, "hr:payroll:write", (tx, access) => updateCompensation(tx, access, id.parse(request.params.id), compensationPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/compensation-records/:id", request => scoped(request, "hr:payroll:write", (tx, access) => deleteCompensation(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/payroll-periods", request => scoped(request, "hr:payroll:read", (tx, access) => periods(tx, access, periodPage.parse(request.query))));
  app.post("/api/v1/payroll-periods", async (request, reply) => { const created = await scoped(request, "hr:payroll:write", (tx, access) => createPeriod(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), periodInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/payroll-periods/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/payroll-periods/:id", request => scoped(request, "hr:payroll:read", (tx, access) => period(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/payroll-periods/:id", request => scoped(request, "hr:payroll:write", (tx, access) => updatePeriod(tx, access, id.parse(request.params.id), periodPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/payroll-periods/:id", request => scoped(request, "hr:payroll:write", (tx, access) => deletePeriod(tx, access, id.parse(request.params.id))));
  app.post<{ Params: { id: string } }>("/api/v1/payroll-periods/:id/calculate", request => scoped(request, "hr:payroll:write", (tx, access) => calculatePeriod(tx, access, id.parse(request.params.id))));
  app.get<{ Params: { id: string } }>("/api/v1/payroll-periods/:id/inputs", request => scoped(request, "hr:payroll:read", (tx, access) => inputs(tx, access, id.parse(request.params.id), inputPage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/payroll-periods/:id/inputs", async (request, reply) => { const created = await scoped(request, "hr:payroll:write", (tx, access) => createInput(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), inputInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/payroll-periods/" + request.params.id + "/inputs/" + created.id).send(created); });
  app.get<{ Params: { id: string; inputId: string } }>("/api/v1/payroll-periods/:id/inputs/:inputId", request => scoped(request, "hr:payroll:read", (tx, access) => input(tx, access, id.parse(request.params.id), id.parse(request.params.inputId))));
  app.delete<{ Params: { id: string; inputId: string } }>("/api/v1/payroll-periods/:id/inputs/:inputId", request => scoped(request, "hr:payroll:write", (tx, access) => deleteInput(tx, access, id.parse(request.params.id), id.parse(request.params.inputId))));
  app.get<{ Params: { id: string } }>("/api/v1/payroll-periods/:id/results", request => scoped(request, "hr:payroll:read", (tx, access) => results(tx, access, id.parse(request.params.id), resultPage.parse(request.query))));
  app.get<{ Params: { id: string; resultId: string } }>("/api/v1/payroll-periods/:id/results/:resultId", request => scoped(request, "hr:payroll:read", (tx, access) => result(tx, access, id.parse(request.params.id), id.parse(request.params.resultId))));
  app.post<{ Params: { id: string; resultId: string } }>("/api/v1/payroll-periods/:id/results/:resultId/corrections", async (request, reply) => { const created = await scoped(request, "hr:payroll:write", (tx, access) => createCorrection(tx, access, id.parse(request.params.id), id.parse(request.params.resultId), idempotencyKey.parse(request.headers["idempotency-key"]), correctionInput.parse(request.body))); return reply.code(201).send(created); });
  app.patch<{ Params: { id: string; resultId: string; correctionId: string } }>("/api/v1/payroll-periods/:id/results/:resultId/corrections/:correctionId", request => scoped(request, "hr:payroll:write", (tx, access) => updateCorrection(tx, access, id.parse(request.params.id), id.parse(request.params.resultId), id.parse(request.params.correctionId), correctionPatch.parse(request.body))));
  app.post<{ Params: { id: string; resultId: string } }>("/api/v1/payroll-periods/:id/results/:resultId/payslip", async (request, reply) => { const created = await scoped(request, "hr:payroll:write", (tx, access) => createPayslip(tx, access, id.parse(request.params.id), id.parse(request.params.resultId), idempotencyKey.parse(request.headers["idempotency-key"]), payslipInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/payroll-periods/:id/transfers", request => scoped(request, "hr:payroll:read", (tx, access) => transfers(tx, access, id.parse(request.params.id), transferPage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/payroll-periods/:id/transfers", async (request, reply) => { const created = await scoped(request, "hr:payroll:write", (tx, access) => createTransfer(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), transferInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/payroll-periods/" + request.params.id + "/transfers/" + created.id).send(created); });
  app.get<{ Params: { id: string; transferId: string } }>("/api/v1/payroll-periods/:id/transfers/:transferId", request => scoped(request, "hr:payroll:read", (tx, access) => transfer(tx, access, id.parse(request.params.id), id.parse(request.params.transferId))));
  app.patch<{ Params: { id: string; transferId: string } }>("/api/v1/payroll-periods/:id/transfers/:transferId", request => scoped(request, "hr:payroll:write", (tx, access) => updateTransfer(tx, access, id.parse(request.params.id), id.parse(request.params.transferId), transferPatch.parse(request.body))));
  app.get<{ Params: { id: string } }>("/api/v1/payroll-periods/:id/settlements", request => scoped(request, "hr:payroll:read", (tx, access) => settlements(tx, access, id.parse(request.params.id), settlementPage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/payroll-periods/:id/settlements", async (request, reply) => { const created = await scoped(request, "hr:payroll:write", (tx, access) => createSettlement(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), settlementInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string; settlementId: string } }>("/api/v1/payroll-periods/:id/settlements/:settlementId", request => scoped(request, "hr:payroll:read", (tx, access) => settlement(tx, access, id.parse(request.params.id), id.parse(request.params.settlementId))));
  app.patch<{ Params: { id: string; settlementId: string } }>("/api/v1/payroll-periods/:id/settlements/:settlementId", request => scoped(request, "hr:payroll:write", (tx, access) => updateSettlement(tx, access, id.parse(request.params.id), id.parse(request.params.settlementId), settlementPatch.parse(request.body))));
  app.get<{ Params: { id: string; settlementId: string } }>("/api/v1/payroll-periods/:id/settlements/:settlementId/lines", request => scoped(request, "hr:payroll:read", (tx, access) => settlementLines(tx, access, id.parse(request.params.id), id.parse(request.params.settlementId), settlementLinePage.parse(request.query))));
  app.post<{ Params: { id: string; settlementId: string } }>("/api/v1/payroll-periods/:id/settlements/:settlementId/lines", async (request, reply) => { const created = await scoped(request, "hr:payroll:write", (tx, access) => createSettlementLine(tx, access, id.parse(request.params.id), id.parse(request.params.settlementId), idempotencyKey.parse(request.headers["idempotency-key"]), settlementLineInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string; settlementId: string; lineId: string } }>("/api/v1/payroll-periods/:id/settlements/:settlementId/lines/:lineId", request => scoped(request, "hr:payroll:read", (tx, access) => settlementLine(tx, access, id.parse(request.params.id), id.parse(request.params.settlementId), id.parse(request.params.lineId))));
  app.patch<{ Params: { id: string; settlementId: string; lineId: string } }>("/api/v1/payroll-periods/:id/settlements/:settlementId/lines/:lineId", request => scoped(request, "hr:payroll:write", (tx, access) => updateSettlementLine(tx, access, id.parse(request.params.id), id.parse(request.params.settlementId), id.parse(request.params.lineId), settlementLinePatch.parse(request.body))));
  app.get("/api/v1/workflows/definitions", request => scoped(request, "hr:workflows:read", (tx, access) => workflowDefinitions(tx, access, definitionPage.parse(request.query))));
  app.post("/api/v1/workflows/definitions", async (request, reply) => { const created = await scoped(request, "hr:workflows:write", (tx, access) => createWorkflowDefinition(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), definitionInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/workflows/definitions/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/workflows/definitions/:id", request => scoped(request, "hr:workflows:read", (tx, access) => workflowDefinition(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/workflows/definitions/:id", request => scoped(request, "hr:workflows:write", (tx, access) => updateWorkflowDefinition(tx, access, id.parse(request.params.id), definitionPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/workflows/definitions/:id", request => scoped(request, "hr:workflows:write", (tx, access) => deleteWorkflowDefinition(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/workflows/instances", request => scoped(request, "hr:workflows:read", (tx, access) => workflowInstances(tx, access, instancePage.parse(request.query))));
  app.post("/api/v1/workflows/instances", async (request, reply) => { const created = await scoped(request, "hr:workflows:write", (tx, access) => createWorkflowInstance(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), instanceInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/workflows/instances/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/workflows/instances/:id", request => scoped(request, "hr:workflows:read", (tx, access) => workflowInstance(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/workflows/instances/:id", request => scoped(request, "hr:workflows:write", (tx, access) => { instancePatch.parse(request.body); return cancelWorkflowInstance(tx, access, id.parse(request.params.id)); }));
  app.delete<{ Params: { id: string } }>("/api/v1/workflows/instances/:id", request => scoped(request, "hr:workflows:write", (tx, access) => cancelWorkflowInstance(tx, access, id.parse(request.params.id))));
  app.get<{ Params: { id: string } }>("/api/v1/workflows/instances/:id/tasks", request => scoped(request, "hr:workflows:read", (tx, access) => workflowTasks(tx, access, id.parse(request.params.id), taskPage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/workflows/instances/:id/tasks", async (request, reply) => { const created = await scoped(request, "hr:workflows:write", (tx, access) => createWorkflowTask(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), taskInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/workflows/instances/" + request.params.id + "/tasks/" + created.id).send(created); });
  app.get<{ Params: { id: string; taskId: string } }>("/api/v1/workflows/instances/:id/tasks/:taskId", request => scoped(request, "hr:workflows:read", (tx, access) => workflowTask(tx, access, id.parse(request.params.id), id.parse(request.params.taskId))));
  app.patch<{ Params: { id: string; taskId: string } }>("/api/v1/workflows/instances/:id/tasks/:taskId", request => scoped(request, "hr:workflows:write", (tx, access) => updateWorkflowTask(tx, access, id.parse(request.params.id), id.parse(request.params.taskId), taskPatch.parse(request.body))));
  app.get("/api/v1/workflows/delegations", request => scoped(request, "hr:workflows:read", (tx, access) => workflowDelegations(tx, access, delegationPage.parse(request.query))));
  app.post("/api/v1/workflows/delegations", async (request, reply) => { const created = await scoped(request, "hr:workflows:write", (tx, access) => createWorkflowDelegation(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), delegationInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/workflows/delegations/" + created.id).send(created); });
  app.delete<{ Params: { id: string } }>("/api/v1/workflows/delegations/:id", request => scoped(request, "hr:workflows:write", (tx, access) => revokeWorkflowDelegation(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/notifications", request => scoped(request, "hr:notifications:read", (tx, access) => notifications(tx, access, notificationPage.parse(request.query))));
  app.get<{ Params: { id: string } }>("/api/v1/notifications/:id", request => scoped(request, "hr:notifications:read", (tx, access) => notification(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/notifications/:id", request => scoped(request, "hr:notifications:write", (tx, access) => updateNotification(tx, access, id.parse(request.params.id), notificationPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/notifications/:id", request => scoped(request, "hr:notifications:write", (tx, access) => updateNotification(tx, access, id.parse(request.params.id), { status: "DISMISSED" })));
  app.get("/api/v1/bulk-jobs", request => scoped(request, "hr:integrations:read", (tx, access) => bulkJobs(tx, access, bulkJobPage.parse(request.query))));
  app.post("/api/v1/bulk-jobs", async (request, reply) => { const created = await scoped(request, "hr:integrations:write", (tx, access) => createBulkJob(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), bulkJobInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/bulk-jobs/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/bulk-jobs/:id", request => scoped(request, "hr:integrations:read", (tx, access) => bulkJob(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/bulk-jobs/:id", request => scoped(request, "hr:integrations:write", (tx, access) => updateBulkJob(tx, access, id.parse(request.params.id), bulkJobPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/bulk-jobs/:id", request => scoped(request, "hr:integrations:write", (tx, access) => deleteBulkJob(tx, access, id.parse(request.params.id))));
  app.get<{ Params: { id: string } }>("/api/v1/bulk-jobs/:id/errors", request => scoped(request, "hr:integrations:read", (tx, access) => bulkErrors(tx, access, id.parse(request.params.id), bulkErrorPage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/bulk-jobs/:id/errors", async (request, reply) => { const created = await scoped(request, "hr:integrations:write", (tx, access) => createBulkError(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), bulkErrorInput.parse(request.body))); return reply.code(201).send(created); });
  app.put<{ Params: { id: string }; Body: Buffer }>("/api/v1/bulk-jobs/:id/input", { bodyLimit: 50 * 1024 * 1024 }, async (request, reply) => { const result = await scoped(request, "hr:integrations:write", (tx, access) => uploadBulkInput(tx, access, id.parse(request.params.id), request.body)); return reply.send(result); });
  app.post<{ Params: { id: string } }>("/api/v1/bulk-jobs/:id/preview", request => scoped(request, "hr:integrations:write", (tx, access) => previewBulk(tx, access, id.parse(request.params.id))));
  app.get<{ Params: { id: string } }>("/api/v1/bulk-jobs/:id/output", async (request, reply) => { const output = await scoped(request, "hr:integrations:read", (tx, access) => downloadBulkOutput(tx, access, id.parse(request.params.id))); return reply.type("text/csv; charset=utf-8").send(output); });
  app.post<{ Params: { id: string } }>("/api/v1/bulk-jobs/:id/rollback", request => scoped(request, "hr:integrations:write", (tx, access) => rollbackBulkJob(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/webhook-subscriptions", request => scoped(request, "hr:integrations:read", (tx, access) => webhookSubscriptions(tx, access, webhookSubscriptionPage.parse(request.query))));
  app.post("/api/v1/webhook-subscriptions", async (request, reply) => { const created = await scoped(request, "hr:integrations:write", (tx, access) => createWebhookSubscription(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), webhookSubscriptionInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/webhook-subscriptions/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/webhook-subscriptions/:id", request => scoped(request, "hr:integrations:read", (tx, access) => webhookSubscription(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/webhook-subscriptions/:id", request => scoped(request, "hr:integrations:write", (tx, access) => updateWebhookSubscription(tx, access, id.parse(request.params.id), webhookSubscriptionPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/webhook-subscriptions/:id", request => scoped(request, "hr:integrations:write", (tx, access) => deleteWebhookSubscription(tx, access, id.parse(request.params.id))));
  app.get<{ Params: { id: string } }>("/api/v1/webhook-subscriptions/:id/deliveries", request => scoped(request, "hr:integrations:read", (tx, access) => webhookDeliveries(tx, access, id.parse(request.params.id), webhookDeliveryPage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/webhook-subscriptions/:id/deliveries", async (request, reply) => { const created = await scoped(request, "hr:integrations:write", (tx, access) => createWebhookDelivery(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), webhookDeliveryInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string; deliveryId: string } }>("/api/v1/webhook-subscriptions/:id/deliveries/:deliveryId", request => scoped(request, "hr:integrations:read", (tx, access) => webhookDelivery(tx, access, id.parse(request.params.id), id.parse(request.params.deliveryId))));
  app.patch<{ Params: { id: string; deliveryId: string } }>("/api/v1/webhook-subscriptions/:id/deliveries/:deliveryId", request => scoped(request, "hr:integrations:write", (tx, access) => updateWebhookDelivery(tx, access, id.parse(request.params.id), id.parse(request.params.deliveryId), webhookDeliveryPatch.parse(request.body))));
  app.get("/api/v1/retention-policies", request => scoped(request, "hr:compliance:read", (tx, access) => retentionPolicies(tx, access, retentionPolicyPage.parse(request.query))));
  app.post("/api/v1/retention-policies", async (request, reply) => { const created = await scoped(request, "hr:compliance:write", (tx, access) => createRetentionPolicy(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), retentionPolicyInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/retention-policies/:id", request => scoped(request, "hr:compliance:read", (tx, access) => retentionPolicy(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/retention-policies/:id", request => scoped(request, "hr:compliance:write", (tx, access) => updateRetentionPolicy(tx, access, id.parse(request.params.id), retentionPolicyPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/retention-policies/:id", request => scoped(request, "hr:compliance:write", (tx, access) => deleteRetentionPolicy(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/legal-holds", request => scoped(request, "hr:compliance:read", (tx, access) => legalHolds(tx, access, legalHoldPage.parse(request.query))));
  app.post("/api/v1/legal-holds", async (request, reply) => { const created = await scoped(request, "hr:compliance:write", (tx, access) => createLegalHold(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), legalHoldInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/legal-holds/:id", request => scoped(request, "hr:compliance:read", (tx, access) => legalHold(tx, access, id.parse(request.params.id))));
  app.delete<{ Params: { id: string } }>("/api/v1/legal-holds/:id", request => scoped(request, "hr:compliance:write", (tx, access) => releaseLegalHold(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/compliance-requests", request => scoped(request, "hr:compliance:read", (tx, access) => complianceRequests(tx, access, compliancePage.parse(request.query))));
  app.post("/api/v1/compliance-requests", async (request, reply) => { const created = await scoped(request, "hr:compliance:write", (tx, access) => createComplianceRequest(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), complianceInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/compliance-requests/:id", request => scoped(request, "hr:compliance:read", (tx, access) => complianceRequest(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/compliance-requests/:id", request => scoped(request, "hr:compliance:write", (tx, access) => updateComplianceRequest(tx, access, id.parse(request.params.id), compliancePatch.parse(request.body))));
  app.get("/api/v1/holiday-calendars", request => scoped(request, "hr:organization:read", (tx, access) => calendars(tx, access, calendarPage.parse(request.query))));
  app.post("/api/v1/holiday-calendars", async (request, reply) => { const created = await scoped(request, "hr:organization:write", (tx, access) => createCalendar(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), calendarInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/holiday-calendars/:id", request => scoped(request, "hr:organization:read", (tx, access) => calendar(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/holiday-calendars/:id", request => scoped(request, "hr:organization:write", (tx, access) => updateCalendar(tx, access, id.parse(request.params.id), calendarPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/holiday-calendars/:id", request => scoped(request, "hr:organization:write", (tx, access) => deleteCalendar(tx, access, id.parse(request.params.id))));
  app.get<{ Params: { id: string } }>("/api/v1/holiday-calendars/:id/holidays", request => scoped(request, "hr:organization:read", (tx, access) => holidays(tx, access, id.parse(request.params.id), holidayPage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/holiday-calendars/:id/holidays", async (request, reply) => { const created = await scoped(request, "hr:organization:write", (tx, access) => createHoliday(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), holidayInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/holidays/:id", request => scoped(request, "hr:organization:read", (tx, access) => holiday(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/holidays/:id", request => scoped(request, "hr:organization:write", (tx, access) => updateHoliday(tx, access, id.parse(request.params.id), holidayPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/holidays/:id", request => scoped(request, "hr:organization:write", (tx, access) => deleteHoliday(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/work-schedules", request => scoped(request, "hr:time:read", (tx, access) => schedules(tx, access, schedulePage.parse(request.query))));
  app.post("/api/v1/work-schedules", async (request, reply) => { const created = await scoped(request, "hr:time:write", (tx, access) => createSchedule(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), scheduleInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/work-schedules/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/work-schedules/:id", request => scoped(request, "hr:time:read", (tx, access) => schedule(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/work-schedules/:id", request => scoped(request, "hr:time:write", (tx, access) => updateSchedule(tx, access, id.parse(request.params.id), schedulePatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/work-schedules/:id", request => scoped(request, "hr:time:write", (tx, access) => deleteSchedule(tx, access, id.parse(request.params.id))));
  app.get<{ Params: { id: string } }>("/api/v1/work-schedules/:id/days", request => scoped(request, "hr:time:read", (tx, access) => scheduleDays(tx, access, id.parse(request.params.id), schedulePage.parse(request.query))));
  app.post<{ Params: { id: string } }>("/api/v1/work-schedules/:id/days", async (request, reply) => { const created = await scoped(request, "hr:time:write", (tx, access) => createScheduleDay(tx, access, id.parse(request.params.id), idempotencyKey.parse(request.headers["idempotency-key"]), scheduleDayInput.parse(request.body))); return reply.code(201).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/work-schedule-days/:id", request => scoped(request, "hr:time:read", (tx, access) => scheduleDay(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/work-schedule-days/:id", request => scoped(request, "hr:time:write", (tx, access) => updateScheduleDay(tx, access, id.parse(request.params.id), scheduleDayPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/work-schedule-days/:id", request => scoped(request, "hr:time:write", (tx, access) => deleteScheduleDay(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/work-schedule-assignments", request => scoped(request, "hr:time:read", (tx, access) => assignments(tx, access, assignmentPage.parse(request.query))));
  app.post("/api/v1/work-schedule-assignments", async (request, reply) => { const created = await scoped(request, "hr:time:write", (tx, access) => createAssignment(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), assignmentInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/work-schedule-assignments/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/work-schedule-assignments/:id", request => scoped(request, "hr:time:read", (tx, access) => assignment(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/work-schedule-assignments/:id", request => scoped(request, "hr:time:write", (tx, access) => updateAssignment(tx, access, id.parse(request.params.id), assignmentPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/work-schedule-assignments/:id", request => scoped(request, "hr:time:write", (tx, access) => deleteAssignment(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/overtime-rules", request => scoped(request, "hr:time:read", (tx, access) => overtimeRules(tx, access, overtimeRulePage.parse(request.query))));
  app.post("/api/v1/overtime-rules", async (request, reply) => { const created = await scoped(request, "hr:time:write", (tx, access) => createOvertimeRule(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), overtimeRuleInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/overtime-rules/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/overtime-rules/:id", request => scoped(request, "hr:time:read", (tx, access) => overtimeRule(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/overtime-rules/:id", request => scoped(request, "hr:time:write", (tx, access) => updateOvertimeRule(tx, access, id.parse(request.params.id), overtimeRulePatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/overtime-rules/:id", request => scoped(request, "hr:time:write", (tx, access) => deleteOvertimeRule(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/time-summaries", request => scoped(request, "hr:time:read", (tx, access) => timeSummary(tx, access, timeSummaryQuery.parse(request.query))));
  app.get("/api/v1/telework-policies", request => scoped(request, "hr:time:read", (tx, access) => teleworkPolicies(tx, access, teleworkPolicyPage.parse(request.query))));
  app.post("/api/v1/telework-policies", async (request, reply) => { const created = await scoped(request, "hr:time:write", (tx, access) => createTeleworkPolicy(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), teleworkPolicyInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/telework-policies/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/telework-policies/:id", request => scoped(request, "hr:time:read", (tx, access) => teleworkPolicy(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/telework-policies/:id", request => scoped(request, "hr:time:write", (tx, access) => updateTeleworkPolicy(tx, access, id.parse(request.params.id), teleworkPolicyPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/telework-policies/:id", request => scoped(request, "hr:time:write", (tx, access) => deleteTeleworkPolicy(tx, access, id.parse(request.params.id))));
  app.get("/api/v1/telework-declarations", request => scoped(request, "hr:time:read", (tx, access) => teleworkDeclarations(tx, access, teleworkDeclarationPage.parse(request.query))));
  app.post("/api/v1/telework-declarations", async (request, reply) => { const created = await scoped(request, "hr:time:write", (tx, access) => createTeleworkDeclaration(tx, access, idempotencyKey.parse(request.headers["idempotency-key"]), teleworkDeclarationInput.parse(request.body))); return reply.code(201).header("Location", "/api/v1/telework-declarations/" + created.id).send(created); });
  app.get<{ Params: { id: string } }>("/api/v1/telework-declarations/:id", request => scoped(request, "hr:time:read", (tx, access) => teleworkDeclaration(tx, access, id.parse(request.params.id))));
  app.patch<{ Params: { id: string } }>("/api/v1/telework-declarations/:id", request => scoped(request, "hr:time:write", (tx, access) => updateTeleworkDeclaration(tx, access, id.parse(request.params.id), teleworkDeclarationPatch.parse(request.body))));
  app.delete<{ Params: { id: string } }>("/api/v1/telework-declarations/:id", request => scoped(request, "hr:time:write", (tx, access) => deleteTeleworkDeclaration(tx, access, id.parse(request.params.id))));
  return app;
}

function publicError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof ZodError) return new ApiError(400, "invalid_request");
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return new ApiError(409, "duplicate");
    if (error.code === "P2003") return new ApiError(422, "invalid_reference");
    if (["P1001", "P1002", "P1017", "P2024", "P2028"].includes(error.code)) {
      return new ApiError(503, "database_unavailable");
    }
  }
  if (error instanceof Prisma.PrismaClientInitializationError) return new ApiError(503, "database_unavailable");
  if (error && typeof error === "object" && "statusCode" in error
      && typeof error.statusCode === "number" && [400, 413, 415].includes(error.statusCode)) {
    return new ApiError(error.statusCode, "invalid_request");
  }
  if (error && typeof error === "object" && "statusCode" in error
      && error.statusCode === 429) return new ApiError(429, "rate_limited");
  return new ApiError(500, "internal_error");
}

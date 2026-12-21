import { spawn } from "node:child_process";
import { readdir, readFile, rm, stat } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";

const startedAt = Date.now();
const objectRoot = `.siper-demo/objects-${process.pid}`;
const child = spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/demo.ts"], {
  cwd: process.cwd(),
  env: { ...process.env, SIPER_DEMO_PORT: "0", SIPER_OBJECT_ROOT: objectRoot, SIPER_OBJECT_ENCRYPTION_KEY: "11".repeat(32) },
  stdio: "ignore",
  windowsHide: true
});

function stop() {
  if (!child.killed) child.kill();
}

type DemoSession = {
  url: string;
  issuer: string;
  operator: string;
  reader: string;
  organizationId: string;
  otherOrganizationId: string;
  north: string;
  south: string;
  departmentId: string;
  positionId: string;
};

async function sessionFile(): Promise<DemoSession> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const files = await readdir(".siper-demo").catch(() => []);
    for (const file of files.filter(name => name.startsWith("session-") && name.endsWith(".json"))) {
      const path = `.siper-demo/${file}`;
      if ((await stat(path)).mtimeMs < startedAt - 1_000) continue;
      const session = JSON.parse(await readFile(path, "utf8")) as Partial<DemoSession>;
      if (session.url && session.operator && session.reader && session.organizationId && session.otherOrganizationId && session.north && session.south && session.departmentId && session.positionId) {
        return session as DemoSession;
      }
    }
    await wait(250);
  }
  throw new Error("The synthetic demo did not publish a session");
}

function headers(token: string, organizationId: string, idempotencyKey?: string) {
  return {
    Authorization: `Bearer ${token}`,
    "X-Tenant-Id": organizationId,
    ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {})
  };
}

try {
  const demo = await sessionFile();
  const health = await fetch(`${demo.url}/health`);
  assert.equal(health.status, 200);
  const readiness = await fetch(`${demo.url}/health/ready`);
  assert.equal(readiness.status, 200);
  assert.equal((await readiness.json() as { status: string }).status, "ok");
  const index = await fetch(`${demo.url}/api/v1`);
  assert.equal(index.status, 200);
  const indexBody = await index.json() as { resources: string[] };
  assert.ok(indexBody.resources.includes("organization"));

  const unauthenticated = await fetch(`${demo.url}/api/v1/employees`, { headers: { "X-Tenant-Id": demo.organizationId } });
  assert.equal(unauthenticated.status, 401);

  const reader = headers(demo.reader, demo.organizationId);
  const visible = await fetch(`${demo.url}/api/v1/employees`, { headers: reader });
  assert.equal(visible.status, 200);
  const visibleBody = await visible.json() as { items: Array<{ id: string; establishmentId: string }> };
  assert.equal(visibleBody.items.length, 1);
  assert.equal(visibleBody.items[0]?.establishmentId, demo.north);

  const organizationResponse = await fetch(`${demo.url}/api/v1/organization`, { headers: headers(demo.operator, demo.organizationId) });
  assert.equal(organizationResponse.status, 200);
  const organization = await organizationResponse.json() as { id: string; name: string; active: boolean };
  assert.equal(organization.id, demo.organizationId);
  assert.equal(organization.active, true);
  const organizationUpdated = await fetch(`${demo.url}/api/v1/organization`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ name: "Demo A Renamed" })
  });
  assert.equal(organizationUpdated.status, 200);
  assert.equal((await organizationUpdated.json() as { name: string }).name, "Demo A Renamed");

  const employeeDetail = await fetch(`${demo.url}/api/v1/employees/${visibleBody.items[0]!.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(employeeDetail.status, 200);
  assert.equal((await employeeDetail.json() as { id: string }).id, visibleBody.items[0]!.id);
  const employeeUpdated = await fetch(`${demo.url}/api/v1/employees/${visibleBody.items[0]!.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ email: "demo.updated@example.invalid", birthDate: "1990-01-02", status: "INACTIVE" })
  });
  assert.equal(employeeUpdated.status, 200);
  const employeeUpdatedBody = await employeeUpdated.json() as { email: string; birthDate: string; status: string };
  assert.equal(employeeUpdatedBody.email, "demo.updated@example.invalid");
  assert.equal(employeeUpdatedBody.birthDate, "1990-01-02T00:00:00.000Z");
  assert.equal(employeeUpdatedBody.status, "INACTIVE");
  const employeeReactivated = await fetch(`${demo.url}/api/v1/employees/${visibleBody.items[0]!.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "ACTIVE" })
  });
  assert.equal(employeeReactivated.status, 200);

  const renamedDepartment = await fetch(`${demo.url}/api/v1/departments/${demo.departmentId}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ name: "Support Renamed" })
  });
  assert.equal(renamedDepartment.status, 200);
  assert.equal((await renamedDepartment.json() as { name: string }).name, "Support Renamed");
  const departmentDetail = await fetch(`${demo.url}/api/v1/departments/${demo.departmentId}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(departmentDetail.status, 200);
  const renamedEstablishment = await fetch(`${demo.url}/api/v1/establishments/${demo.north}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ name: "Nord Renamed" })
  });
  assert.equal(renamedEstablishment.status, 200);
  const establishmentDetail = await fetch(`${demo.url}/api/v1/establishments/${demo.north}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(establishmentDetail.status, 200);
  const renamedPosition = await fetch(`${demo.url}/api/v1/positions/${demo.positionId}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ name: "Assistant Renamed" })
  });
  assert.equal(renamedPosition.status, 200);
  const positionDetail = await fetch(`${demo.url}/api/v1/positions/${demo.positionId}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(positionDetail.status, 200);

  const contractPayload = { employeeId: visibleBody.items[0]!.id, type: "PERMANENT", startDate: "2026-01-01" };
  const contractKey = `contract-${startedAt}`;
  const contractHeaders = headers(demo.operator, demo.organizationId, contractKey);
  const contractCreated = await fetch(`${demo.url}/api/v1/contracts`, {
    method: "POST", headers: { ...contractHeaders, "Content-Type": "application/json" }, body: JSON.stringify(contractPayload)
  });
  assert.equal(contractCreated.status, 201);
  const contract = await contractCreated.json() as { id: string };
  const overlappingContract = await fetch(`${demo.url}/api/v1/contracts`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `contract-overlap-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify(contractPayload)
  });
  assert.equal(overlappingContract.status, 409);
  const contractDetail = await fetch(`${demo.url}/api/v1/contracts/${contract.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(contractDetail.status, 200);
  const contractReplay = await fetch(`${demo.url}/api/v1/contracts`, {
    method: "POST", headers: { ...contractHeaders, "Content-Type": "application/json" }, body: JSON.stringify(contractPayload)
  });
  assert.equal(contractReplay.status, 201);
  assert.deepEqual(await contractReplay.json(), contract);
  const contractList = await fetch(`${demo.url}/api/v1/contracts?employeeId=${contractPayload.employeeId}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(contractList.status, 200);
  const contractItems = await contractList.json() as { items: Array<{ id: string; status: string; startDate: string }> };
  assert.equal(contractItems.items.find(item => item.id === contract.id)?.startDate, "2026-01-01");
  const contractUpdated = await fetch(`${demo.url}/api/v1/contracts/${contract.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "EXPIRED", endDate: "2026-06-30" })
  });
  assert.equal(contractUpdated.status, 200);
  assert.equal((await contractUpdated.json() as { status: string }).status, "EXPIRED");

  const attendancePayload = { employeeId: visibleBody.items[0]!.id, date: "2026-02-01", status: "PRESENT", checkIn: "2026-02-01T08:00:00.000Z", checkOut: "2026-02-01T16:00:00.000Z" };
  const attendanceKey = `attendance-${startedAt}`;
  const attendanceHeaders = headers(demo.operator, demo.organizationId, attendanceKey);
  const attendanceCreated = await fetch(`${demo.url}/api/v1/attendance`, {
    method: "POST", headers: { ...attendanceHeaders, "Content-Type": "application/json" }, body: JSON.stringify(attendancePayload)
  });
  assert.equal(attendanceCreated.status, 201);
  const attendance = await attendanceCreated.json() as { id: string };
  const attendanceDetail = await fetch(`${demo.url}/api/v1/attendance/${attendance.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(attendanceDetail.status, 200);
  const attendanceReplay = await fetch(`${demo.url}/api/v1/attendance`, {
    method: "POST", headers: { ...attendanceHeaders, "Content-Type": "application/json" }, body: JSON.stringify(attendancePayload)
  });
  assert.equal(attendanceReplay.status, 201);
  assert.deepEqual(await attendanceReplay.json(), attendance);
  const attendanceList = await fetch(`${demo.url}/api/v1/attendance?dateFrom=2026-02-01&dateTo=2026-02-01`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(attendanceList.status, 200);
  const attendanceItems = await attendanceList.json() as { items: Array<{ id: string; date: string; status: string }> };
  assert.equal(attendanceItems.items.find(item => item.id === attendance.id)?.date, "2026-02-01");
  const attendanceUpdated = await fetch(`${demo.url}/api/v1/attendance/${attendance.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "LATE" })
  });
  assert.equal(attendanceUpdated.status, 200);
  assert.equal((await attendanceUpdated.json() as { status: string }).status, "LATE");
  const emptyAttendancePatch = await fetch(`${demo.url}/api/v1/attendance/${attendance.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({})
  });
  assert.equal(emptyAttendancePatch.status, 400);

  const leavePayload = { employeeId: visibleBody.items[0]!.id, type: "ANNUAL", startDate: "2026-03-01", endDate: "2026-03-05", reason: "Synthetic leave" };
  const leaveKey = `leave-${startedAt}`;
  const leaveHeaders = headers(demo.operator, demo.organizationId, leaveKey);
  const leaveCreated = await fetch(`${demo.url}/api/v1/leave-requests`, {
    method: "POST", headers: { ...leaveHeaders, "Content-Type": "application/json" }, body: JSON.stringify(leavePayload)
  });
  assert.equal(leaveCreated.status, 201);
  const leave = await leaveCreated.json() as { id: string };
  const overlappingLeave = await fetch(`${demo.url}/api/v1/leave-requests`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `leave-overlap-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ ...leavePayload, reason: "Overlapping request" })
  });
  assert.equal(overlappingLeave.status, 409);
  const leaveDetail = await fetch(`${demo.url}/api/v1/leave-requests/${leave.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(leaveDetail.status, 200);
  const leaveList = await fetch(`${demo.url}/api/v1/leave-requests?status=PENDING`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(leaveList.status, 200);
  const leaveItems = await leaveList.json() as { items: Array<{ id: string; status: string; startDate: string }> };
  assert.equal(leaveItems.items.find(item => item.id === leave.id)?.startDate, "2026-03-01");
  const overlappingLeaveList = await fetch(`${demo.url}/api/v1/leave-requests?dateFrom=2026-03-03&dateTo=2026-03-03`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(overlappingLeaveList.status, 200);
  const overlappingLeaveItems = await overlappingLeaveList.json() as { items: Array<{ id: string }> };
  assert.ok(overlappingLeaveItems.items.some(item => item.id === leave.id));
  const leaveApproved = await fetch(`${demo.url}/api/v1/leave-requests/${leave.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" })
  });
  assert.equal(leaveApproved.status, 200);
  assert.equal((await leaveApproved.json() as { status: string }).status, "APPROVED");
  const leaveInvalidTransition = await fetch(`${demo.url}/api/v1/leave-requests/${leave.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "REJECTED" })
  });
  assert.equal(leaveInvalidTransition.status, 409);

  const requisitionPayload = { title: "Synthetic backend engineer", description: "Recruiting smoke journey" };
  const requisitionCreated = await fetch(`${demo.url}/api/v1/recruiting/requisitions`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `requisition-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify(requisitionPayload)
  });
  assert.equal(requisitionCreated.status, 201);
  const requisition = await requisitionCreated.json() as { id: string };
  const requisitionDetail = await fetch(`${demo.url}/api/v1/recruiting/requisitions/${requisition.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(requisitionDetail.status, 200);
  assert.equal((await requisitionDetail.json() as { status: string }).status, "DRAFT");
  const requisitionOpened = await fetch(`${demo.url}/api/v1/recruiting/requisitions/${requisition.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "OPEN" })
  });
  assert.equal(requisitionOpened.status, 200);
  const candidatePayload = { firstName: "Ada", lastName: "Candidate", email: `ada-${startedAt}@example.test`, source: "synthetic" };
  const candidateCreated = await fetch(`${demo.url}/api/v1/recruiting/candidates`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `candidate-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify(candidatePayload)
  });
  assert.equal(candidateCreated.status, 201);
  const candidate = await candidateCreated.json() as { id: string };
  const applicationCreated = await fetch(`${demo.url}/api/v1/recruiting/applications`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `application-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ requisitionId: requisition.id, candidateId: candidate.id })
  });
  assert.equal(applicationCreated.status, 201);
  const application = await applicationCreated.json() as { id: string };
  const applicationScreened = await fetch(`${demo.url}/api/v1/recruiting/applications/${application.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "SCREENING" })
  });
  assert.equal(applicationScreened.status, 200);
  assert.equal((await applicationScreened.json() as { status: string }).status, "SCREENING");

  const onboardingCreated = await fetch(`${demo.url}/api/v1/onboarding/cases`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `onboarding-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, startDate: "2026-04-01", dueDate: "2026-04-15", notes: "Synthetic onboarding" })
  });
  assert.equal(onboardingCreated.status, 201);
  const onboarding = await onboardingCreated.json() as { id: string };
  const taskCreated = await fetch(`${demo.url}/api/v1/onboarding/cases/${onboarding.id}/tasks`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `onboarding-task-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ title: "Collect identity document", dueDate: "2026-04-05" })
  });
  assert.equal(taskCreated.status, 201);
  const onboardingTask = await taskCreated.json() as { id: string };
  const taskStarted = await fetch(`${demo.url}/api/v1/onboarding/tasks/${onboardingTask.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "IN_PROGRESS" })
  });
  assert.equal(taskStarted.status, 200);
  const taskCompleted = await fetch(`${demo.url}/api/v1/onboarding/tasks/${onboardingTask.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED" })
  });
  assert.equal(taskCompleted.status, 200);
  const onboardingStarted = await fetch(`${demo.url}/api/v1/onboarding/cases/${onboarding.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "IN_PROGRESS" })
  });
  assert.equal(onboardingStarted.status, 200);
  const onboardingCompleted = await fetch(`${demo.url}/api/v1/onboarding/cases/${onboarding.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED" })
  });
  assert.equal(onboardingCompleted.status, 200);

  const workflowMembershipList = await fetch(`${demo.url}/api/v1/memberships`, { headers: headers(demo.operator, demo.organizationId) });
  assert.equal(workflowMembershipList.status, 200);
  const workflowMemberships = await workflowMembershipList.json() as { items: Array<{ id: string; subject: string }> };
  const operatorMembership = workflowMemberships.items.find(item => item.subject === "operator")!;
  const readerMembership = workflowMemberships.items.find(item => item.subject === "reader")!;
  const workflowDefinitionCreated = await fetch(`${demo.url}/api/v1/workflows/definitions`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `workflow-definition-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ key: `leave-approval-${startedAt}`, name: "Leave approval", resourceType: "leave-request", steps: [{ key: "manager", label: "Manager approval" }] })
  });
  assert.equal(workflowDefinitionCreated.status, 201);
  const workflowDefinition = await workflowDefinitionCreated.json() as { id: string };
  const workflowDefinitionActivated = await fetch(`${demo.url}/api/v1/workflows/definitions/${workflowDefinition.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "ACTIVE" })
  });
  assert.equal(workflowDefinitionActivated.status, 200);
  const delegationCreated = await fetch(`${demo.url}/api/v1/workflows/delegations`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `workflow-delegation-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ delegateMembershipId: readerMembership.id, startsAt: new Date(Date.now() - 60_000).toISOString(), endsAt: new Date(Date.now() + 3_600_000).toISOString(), reason: "Synthetic coverage" })
  });
  assert.equal(delegationCreated.status, 201);
  const workflowInstanceCreated = await fetch(`${demo.url}/api/v1/workflows/instances`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `workflow-instance-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ definitionId: workflowDefinition.id, resourceId: visibleBody.items[0]!.id, subjectReference: "employee:synthetic" })
  });
  assert.equal(workflowInstanceCreated.status, 201);
  const workflowInstance = await workflowInstanceCreated.json() as { id: string };
  const workflowTaskCreated = await fetch(`${demo.url}/api/v1/workflows/instances/${workflowInstance.id}/tasks`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `workflow-task-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ stepKey: "manager", assigneeMembershipId: operatorMembership.id })
  });
  assert.equal(workflowTaskCreated.status, 201);
  const workflowTask = await workflowTaskCreated.json() as { id: string };
  const readerNotifications = await fetch(`${demo.url}/api/v1/notifications`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(readerNotifications.status, 200);
  const notificationBody = await readerNotifications.json() as { items: Array<{ id: string; resourceId: string }> };
  const workflowNotification = notificationBody.items.find(item => item.resourceId === workflowInstance.id)!;
  assert.ok(workflowNotification);
  const notificationRead = await fetch(`${demo.url}/api/v1/notifications/${workflowNotification.id}`, {
    method: "PATCH", headers: { ...headers(demo.reader, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "READ" })
  });
  assert.equal(notificationRead.status, 200);
  const readerTask = await fetch(`${demo.url}/api/v1/workflows/instances/${workflowInstance.id}/tasks/${workflowTask.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(readerTask.status, 200);
  assert.equal((await readerTask.json() as { assigneeMembershipId: string }).assigneeMembershipId, readerMembership.id);
  const workflowTaskApproved = await fetch(`${demo.url}/api/v1/workflows/instances/${workflowInstance.id}/tasks/${workflowTask.id}`, {
    method: "PATCH", headers: { ...headers(demo.reader, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED", comment: "Synthetic approval" })
  });
  assert.equal(workflowTaskApproved.status, 200);
  const workflowInstanceDetail = await fetch(`${demo.url}/api/v1/workflows/instances/${workflowInstance.id}`, { headers: headers(demo.operator, demo.organizationId) });
  assert.equal(workflowInstanceDetail.status, 200);
  assert.equal((await workflowInstanceDetail.json() as { status: string }).status, "APPROVED");

  const documentPayload = { employeeId: visibleBody.items[0]!.id, type: "IDENTITY", name: "Synthetic identity document", storageKey: `tenants/${demo.organizationId}/employees/${visibleBody.items[0]!.id}/identity.pdf`, contentType: "application/pdf", sizeBytes: 2048, checksum: "a".repeat(64), expiresAt: "2027-04-01" };
  const documentCreated = await fetch(`${demo.url}/api/v1/documents`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `document-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify(documentPayload)
  });
  assert.equal(documentCreated.status, 201);
  const document = await documentCreated.json() as { id: string };
  const documentContent = Buffer.from("SIPER encrypted document smoke content");
  const documentUploaded = await fetch(`${demo.url}/api/v1/documents/${document.id}/content`, {
    method: "PUT", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/octet-stream", "X-Siper-Content-Type": "application/pdf" }, body: documentContent
  });
  assert.equal(documentUploaded.status, 200);
  const documentDownloaded = await fetch(`${demo.url}/api/v1/documents/${document.id}/content`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(documentDownloaded.status, 200);
  assert.equal(await documentDownloaded.arrayBuffer().then(value => Buffer.from(value).toString()), documentContent.toString());
  const documentReview = await fetch(`${demo.url}/api/v1/documents/${document.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "UNDER_REVIEW" })
  });
  assert.equal(documentReview.status, 200);
  const documentAccepted = await fetch(`${demo.url}/api/v1/documents/${document.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "ACCEPTED" })
  });
  assert.equal(documentAccepted.status, 200);
  assert.equal((await documentAccepted.json() as { status: string }).status, "ACCEPTED");
  const documentedLeaveCreated = await fetch(`${demo.url}/api/v1/leave-requests`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `documented-leave-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, type: "SICK", startDate: "2026-07-01", endDate: "2026-07-02", supportingDocumentId: document.id, reason: "Medical justification" })
  });
  assert.equal(documentedLeaveCreated.status, 201);
  const documentedLeave = await documentedLeaveCreated.json() as { id: string };
  const documentedLeaveDetail = await fetch(`${demo.url}/api/v1/leave-requests/${documentedLeave.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(documentedLeaveDetail.status, 200);
  assert.equal((await documentedLeaveDetail.json() as { supportingDocumentId: string | null }).supportingDocumentId, document.id);
  const documentedLeaveApproved = await fetch(`${demo.url}/api/v1/leave-requests/${documentedLeave.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" }) });
  assert.equal(documentedLeaveApproved.status, 200);

  const offboardingCreated = await fetch(`${demo.url}/api/v1/offboarding/cases`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `offboarding-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, reason: "Synthetic departure", startDate: "2026-05-01", dueDate: "2026-05-15" })
  });
  assert.equal(offboardingCreated.status, 201);
  const offboarding = await offboardingCreated.json() as { id: string };
  const offboardingTaskCreated = await fetch(`${demo.url}/api/v1/offboarding/cases/${offboarding.id}/tasks`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `offboarding-task-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ title: "Revoke external access", dueDate: "2026-05-05" })
  });
  assert.equal(offboardingTaskCreated.status, 201);
  const offboardingTask = await offboardingTaskCreated.json() as { id: string };
  const blockedCompletion = await fetch(`${demo.url}/api/v1/offboarding/cases/${offboarding.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED" })
  });
  assert.equal(blockedCompletion.status, 409);
  const offboardingStarted = await fetch(`${demo.url}/api/v1/offboarding/cases/${offboarding.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "IN_PROGRESS" })
  });
  assert.equal(offboardingStarted.status, 200);
  const offboardingTaskStarted = await fetch(`${demo.url}/api/v1/offboarding/tasks/${offboardingTask.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "IN_PROGRESS" })
  });
  assert.equal(offboardingTaskStarted.status, 200);
  const offboardingTaskDone = await fetch(`${demo.url}/api/v1/offboarding/tasks/${offboardingTask.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED" })
  });
  assert.equal(offboardingTaskDone.status, 200);
  const offboardingCompleted = await fetch(`${demo.url}/api/v1/offboarding/cases/${offboarding.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED" })
  });
  assert.equal(offboardingCompleted.status, 200);

  const timeCreated = await fetch(`${demo.url}/api/v1/time-entries`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `time-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, workDate: "2026-06-01", startAt: "2026-06-01T08:00:00.000Z", endAt: "2026-06-01T16:00:00.000Z", kind: "REGULAR" })
  });
  assert.equal(timeCreated.status, 201);
  const timeEntry = await timeCreated.json() as { id: string };
  const overlapTime = await fetch(`${demo.url}/api/v1/time-entries`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `time-overlap-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, workDate: "2026-06-01", startAt: "2026-06-01T12:00:00.000Z", endAt: "2026-06-01T17:00:00.000Z", kind: "OVERTIME" }) });
  assert.equal(overlapTime.status, 409);
  const timeSubmitted = await fetch(`${demo.url}/api/v1/time-entries/${timeEntry.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "SUBMITTED" }) });
  assert.equal(timeSubmitted.status, 200);
  const timeApproved = await fetch(`${demo.url}/api/v1/time-entries/${timeEntry.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" }) });
  assert.equal(timeApproved.status, 200);
  const overtimeRuleCreated = await fetch(`${demo.url}/api/v1/overtime-rules`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `overtime-rule-${startedAt}`), "Content-Type": "application/json" },
    body: JSON.stringify({ name: `Standard overtime ${startedAt}`, weeklyMinutesThreshold: 600, multiplierPercent: 125 })
  });
  assert.equal(overtimeRuleCreated.status, 201);
  const overtimeRule = await overtimeRuleCreated.json() as { id: string };
  const overtimeRuleUpdated = await fetch(`${demo.url}/api/v1/overtime-rules/${overtimeRule.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ dailyMinutesThreshold: 480 })
  });
  assert.equal(overtimeRuleUpdated.status, 200);
  const overtimeRuleDetail = await fetch(`${demo.url}/api/v1/overtime-rules/${overtimeRule.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(overtimeRuleDetail.status, 200);
  assert.equal((await overtimeRuleDetail.json() as { dailyMinutesThreshold: number | null }).dailyMinutesThreshold, 480);
  const secondTimeCreated = await fetch(`${demo.url}/api/v1/time-entries`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `time-second-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, workDate: "2026-06-02", startAt: "2026-06-02T08:00:00.000Z", endAt: "2026-06-02T12:00:00.000Z", kind: "REGULAR" })
  });
  assert.equal(secondTimeCreated.status, 201);
  const secondTimeEntry = await secondTimeCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/time-entries/${secondTimeEntry.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "SUBMITTED" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/time-entries/${secondTimeEntry.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" }) })).status, 200);
  const timeSummaryResponse = await fetch(`${demo.url}/api/v1/time-summaries?employeeId=${visibleBody.items[0]!.id}&dateFrom=2026-06-01&dateTo=2026-06-02&ruleId=${overtimeRule.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(timeSummaryResponse.status, 200);
  const timeSummaryBody = await timeSummaryResponse.json() as { approvedMinutes: number; regularMinutes: number; overtimeMinutes: number };
  assert.equal(timeSummaryBody.approvedMinutes, 720);
  assert.equal(timeSummaryBody.regularMinutes, 600);
  assert.equal(timeSummaryBody.overtimeMinutes, 120);
  assert.equal((await fetch(`${demo.url}/api/v1/overtime-rules/${overtimeRule.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 200);

  const teleworkPolicyCreated = await fetch(`${demo.url}/api/v1/telework-policies`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `telework-policy-${startedAt}`), "Content-Type": "application/json" },
    body: JSON.stringify({ name: `Hybrid ${startedAt}`, maxDaysPerWeek: 2, requireApproval: true, homeAllowed: true })
  });
  assert.equal(teleworkPolicyCreated.status, 201);
  const teleworkPolicy = await teleworkPolicyCreated.json() as { id: string };
  const teleworkPolicyUpdated = await fetch(`${demo.url}/api/v1/telework-policies/${teleworkPolicy.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ coworkingAllowed: true })
  });
  assert.equal(teleworkPolicyUpdated.status, 200);
  const teleworkPolicyDetail = await fetch(`${demo.url}/api/v1/telework-policies/${teleworkPolicy.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(teleworkPolicyDetail.status, 200);
  assert.equal((await teleworkPolicyDetail.json() as { coworkingAllowed: boolean }).coworkingAllowed, true);
  const undeclaredTelework = await fetch(`${demo.url}/api/v1/time-entries`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `time-telework-denied-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, workDate: "2026-06-03", startAt: "2026-06-03T08:00:00.000Z", endAt: "2026-06-03T16:00:00.000Z", kind: "TELEWORK" })
  });
  assert.equal(undeclaredTelework.status, 409);
  const teleworkDeclarationCreated = await fetch(`${demo.url}/api/v1/telework-declarations`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `telework-declaration-1-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, workDate: "2026-06-03", location: "HOME" })
  });
  assert.equal(teleworkDeclarationCreated.status, 201);
  const teleworkDeclaration = await teleworkDeclarationCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/telework-declarations/${teleworkDeclaration.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "SUBMITTED" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/telework-declarations/${teleworkDeclaration.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" }) })).status, 200);
  const teleworkTimeCreated = await fetch(`${demo.url}/api/v1/time-entries`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `time-telework-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, workDate: "2026-06-03", startAt: "2026-06-03T08:00:00.000Z", endAt: "2026-06-03T16:00:00.000Z", kind: "TELEWORK" })
  });
  assert.equal(teleworkTimeCreated.status, 201);
  const teleworkTime = await teleworkTimeCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/time-entries/${teleworkTime.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "SUBMITTED" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/time-entries/${teleworkTime.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" }) })).status, 200);
  const secondTeleworkDeclarationCreated = await fetch(`${demo.url}/api/v1/telework-declarations`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `telework-declaration-2-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, workDate: "2026-06-04", location: "COWORKING" })
  });
  assert.equal(secondTeleworkDeclarationCreated.status, 201);
  const secondTeleworkDeclaration = await secondTeleworkDeclarationCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/telework-declarations/${secondTeleworkDeclaration.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "SUBMITTED" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/telework-declarations/${secondTeleworkDeclaration.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" }) })).status, 200);
  const thirdTeleworkDeclarationCreated = await fetch(`${demo.url}/api/v1/telework-declarations`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `telework-declaration-3-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, workDate: "2026-06-05", location: "HOME" })
  });
  assert.equal(thirdTeleworkDeclarationCreated.status, 201);
  const thirdTeleworkDeclaration = await thirdTeleworkDeclarationCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/telework-declarations/${thirdTeleworkDeclaration.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "SUBMITTED" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/telework-declarations/${thirdTeleworkDeclaration.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" }) })).status, 409);
  assert.equal((await fetch(`${demo.url}/api/v1/telework-policies/${teleworkPolicy.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 200);

  const policyCreated = await fetch(`${demo.url}/api/v1/leave-policies`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `policy-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ name: `Annual ${startedAt}`, type: "ANNUAL", annualDays: 25, accrualEnabled: true, carryOverLimit: 5 }) });
  assert.equal(policyCreated.status, 201);
  const policy = await policyCreated.json() as { id: string };
  const balanceCreated = await fetch(`${demo.url}/api/v1/leave-balances`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `balance-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, policyId: policy.id, year: 2026, allocatedDays: 25 }) });
  assert.equal(balanceCreated.status, 201);
  const balance = await balanceCreated.json() as { id: string };
  const balanceUpdated = await fetch(`${demo.url}/api/v1/leave-balances/${balance.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ usedDays: 5 }) });
  assert.equal(balanceUpdated.status, 200);
  assert.equal((await balanceUpdated.json() as { usedDays: number }).usedDays, 5);

  const calendarCreated = await fetch(`${demo.url}/api/v1/holiday-calendars`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `calendar-${startedAt}`), "Content-Type": "application/json" },
    body: JSON.stringify({ name: `France ${startedAt}`, timezone: "Europe/Paris" })
  });
  assert.equal(calendarCreated.status, 201);
  const calendar = await calendarCreated.json() as { id: string };
  const holidayCreated = await fetch(`${demo.url}/api/v1/holiday-calendars/${calendar.id}/holidays`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `holiday-${startedAt}`), "Content-Type": "application/json" },
    body: JSON.stringify({ date: "2026-03-10", name: "Synthetic public holiday", recurring: true })
  });
  assert.equal(holidayCreated.status, 201);
  const holiday = await holidayCreated.json() as { id: string };
  const holidayDetail = await fetch(`${demo.url}/api/v1/holidays/${holiday.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(holidayDetail.status, 200);
  const holidayList = await fetch(`${demo.url}/api/v1/holiday-calendars/${calendar.id}/holidays`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(holidayList.status, 200);
  assert.equal((await holidayList.json() as { items: Array<{ id: string }> }).items.some(item => item.id === holiday.id), true);
  const calendarLeave = await fetch(`${demo.url}/api/v1/leave-requests`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `calendar-leave-${startedAt}`), "Content-Type": "application/json" },
    body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, type: "ANNUAL", startDate: "2026-03-10", endDate: "2026-03-11", holidayCalendarId: calendar.id, reason: "Calendar-aware leave" })
  });
  assert.equal(calendarLeave.status, 201);
  const calendarLeaveBody = await calendarLeave.json() as { id: string };
  const calendarLeaveDetail = await fetch(`${demo.url}/api/v1/leave-requests/${calendarLeaveBody.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(calendarLeaveDetail.status, 200);
  assert.equal((await calendarLeaveDetail.json() as { holidayCalendarId: string | null }).holidayCalendarId, calendar.id);
  const calendarLeaveApproved = await fetch(`${demo.url}/api/v1/leave-requests/${calendarLeaveBody.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" })
  });
  assert.equal(calendarLeaveApproved.status, 200);
  assert.equal((await calendarLeaveApproved.json() as { status: string }).status, "APPROVED");
  const nextYearBalanceCreated = await fetch(`${demo.url}/api/v1/leave-balances`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `balance-next-year-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, policyId: policy.id, year: 2027, allocatedDays: 25 }) });
  assert.equal(nextYearBalanceCreated.status, 201);
  const nextYearBalance = await nextYearBalanceCreated.json() as { id: string };
  const recurringLeaveCreated = await fetch(`${demo.url}/api/v1/leave-requests`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `recurring-leave-${startedAt}`), "Content-Type": "application/json" },
    body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, type: "ANNUAL", startDate: "2027-03-10", endDate: "2027-03-11", holidayCalendarId: calendar.id, reason: "Recurring holiday aware leave" })
  });
  assert.equal(recurringLeaveCreated.status, 201);
  const recurringLeave = await recurringLeaveCreated.json() as { id: string };
  const recurringLeaveApproved = await fetch(`${demo.url}/api/v1/leave-requests/${recurringLeave.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" })
  });
  assert.equal(recurringLeaveApproved.status, 200);
  const nextYearBalanceDetail = await fetch(`${demo.url}/api/v1/leave-balances/${nextYearBalance.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(nextYearBalanceDetail.status, 200);
  assert.equal((await nextYearBalanceDetail.json() as { usedDays: number }).usedDays, 1);
  const accrualRunCreated = await fetch(`${demo.url}/api/v1/leave-accrual-runs`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `accrual-2028-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ policyId: policy.id, year: 2028 }) });
  assert.equal(accrualRunCreated.status, 201);
  const accrualRun = await accrualRunCreated.json() as { id: string };
  const accrualRunDetail = await fetch(`${demo.url}/api/v1/leave-accrual-runs/${accrualRun.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(accrualRunDetail.status, 200);
  const accrualBody = await accrualRunDetail.json() as { createdCount: number; skippedCount: number };
  assert.ok(accrualBody.createdCount >= 1);
  assert.equal(accrualBody.skippedCount, 0);
  const accrualBalanceList = await fetch(`${demo.url}/api/v1/leave-balances?year=2028&employeeId=${visibleBody.items[0]!.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(accrualBalanceList.status, 200);
  const accrualBalance = (await accrualBalanceList.json() as { items: Array<{ allocatedDays: number; carriedDays: number }> }).items[0];
  assert.equal(accrualBalance?.allocatedDays, 25);
  assert.equal(accrualBalance?.carriedDays, 5);

  const scheduleCreated = await fetch(`${demo.url}/api/v1/work-schedules`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `schedule-${startedAt}`), "Content-Type": "application/json" },
    body: JSON.stringify({ name: `Standard ${startedAt}`, timezone: "Europe/Paris" })
  });
  assert.equal(scheduleCreated.status, 201);
  const schedule = await scheduleCreated.json() as { id: string };
  const mondayCreated = await fetch(`${demo.url}/api/v1/work-schedules/${schedule.id}/days`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `schedule-day-1-${startedAt}`), "Content-Type": "application/json" },
    body: JSON.stringify({ weekday: 1, startMinute: 540, endMinute: 1020 })
  });
  assert.equal(mondayCreated.status, 201);
  const monday = await mondayCreated.json() as { id: string };
  const mondayUpdated = await fetch(`${demo.url}/api/v1/work-schedule-days/${monday.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ breakMinutes: 60 })
  });
  assert.equal(mondayUpdated.status, 200);
  assert.equal((await mondayUpdated.json() as { breakMinutes: number }).breakMinutes, 60);
  const tuesdayCreated = await fetch(`${demo.url}/api/v1/work-schedules/${schedule.id}/days`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `schedule-day-2-${startedAt}`), "Content-Type": "application/json" },
    body: JSON.stringify({ weekday: 2, startMinute: 540, endMinute: 1020 })
  });
  assert.equal(tuesdayCreated.status, 201);
  const tuesday = await tuesdayCreated.json() as { id: string };
  const scheduleDaysList = await fetch(`${demo.url}/api/v1/work-schedules/${schedule.id}/days`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(scheduleDaysList.status, 200);
  assert.equal((await scheduleDaysList.json() as { items: Array<{ id: string }> }).items.length, 2);
  const assignmentCreated = await fetch(`${demo.url}/api/v1/work-schedule-assignments`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `schedule-assignment-${startedAt}`), "Content-Type": "application/json" },
    body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, scheduleId: schedule.id, startDate: "2026-01-01", endDate: "2026-12-31" })
  });
  assert.equal(assignmentCreated.status, 201);
  const assignment = await assignmentCreated.json() as { id: string };
  const overlappingAssignment = await fetch(`${demo.url}/api/v1/work-schedule-assignments`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `schedule-assignment-overlap-${startedAt}`), "Content-Type": "application/json" },
    body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, scheduleId: schedule.id, startDate: "2026-06-01", endDate: "2027-01-01" })
  });
  assert.equal(overlappingAssignment.status, 409);
  const assignmentDetail = await fetch(`${demo.url}/api/v1/work-schedule-assignments/${assignment.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(assignmentDetail.status, 200);
  const assignmentList = await fetch(`${demo.url}/api/v1/work-schedule-assignments?employeeId=${visibleBody.items[0]!.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(assignmentList.status, 200);
  assert.equal((await assignmentList.json() as { items: Array<{ id: string }> }).items.some(item => item.id === assignment.id), true);
  const assignmentDeleted = await fetch(`${demo.url}/api/v1/work-schedule-assignments/${assignment.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) });
  assert.equal(assignmentDeleted.status, 200);
  assert.equal((await (await fetch(`${demo.url}/api/v1/work-schedule-days/${tuesday.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).json() as { id: string }).id, tuesday.id);
  assert.equal((await (await fetch(`${demo.url}/api/v1/work-schedule-days/${monday.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).json() as { id: string }).id, monday.id);
  const scheduleDeleted = await fetch(`${demo.url}/api/v1/work-schedules/${schedule.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) });
  assert.equal(scheduleDeleted.status, 200);

  const shiftCreated = await fetch(`${demo.url}/api/v1/work-shifts`, {
    method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `shift-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ name: `Morning ${startedAt}`, timezone: "Europe/Paris", startMinute: 540, endMinute: 1020, breakMinutes: 60 })
  });
  assert.equal(shiftCreated.status, 201);
  const shift = await shiftCreated.json() as { id: string };
  const shiftUpdated = await fetch(`${demo.url}/api/v1/work-shifts/${shift.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ breakMinutes: 30 }) });
  assert.equal(shiftUpdated.status, 200);
  const shiftDetail = await fetch(`${demo.url}/api/v1/work-shifts/${shift.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(shiftDetail.status, 200);
  assert.equal((await shiftDetail.json() as { breakMinutes: number }).breakMinutes, 30);
  const shiftAssignmentCreated = await fetch(`${demo.url}/api/v1/work-shift-assignments`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `shift-assignment-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, shiftId: shift.id, workDate: "2026-06-10", note: "Synthetic shift" }) });
  assert.equal(shiftAssignmentCreated.status, 201);
  const shiftAssignment = await shiftAssignmentCreated.json() as { id: string };
  const duplicateShiftAssignment = await fetch(`${demo.url}/api/v1/work-shift-assignments`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `shift-assignment-duplicate-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, shiftId: shift.id, workDate: "2026-06-10" }) });
  assert.equal(duplicateShiftAssignment.status, 409);
  const shiftAssignmentDetail = await fetch(`${demo.url}/api/v1/work-shift-assignments/${shiftAssignment.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(shiftAssignmentDetail.status, 200);
  const shiftAssignmentList = await fetch(`${demo.url}/api/v1/work-shift-assignments?employeeId=${visibleBody.items[0]!.id}&dateFrom=2026-06-10&dateTo=2026-06-10`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(shiftAssignmentList.status, 200);
  assert.equal((await shiftAssignmentList.json() as { items: Array<{ id: string }> }).items.some(item => item.id === shiftAssignment.id), true);
  const shiftAssignmentCompleted = await fetch(`${demo.url}/api/v1/work-shift-assignments/${shiftAssignment.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED" }) });
  assert.equal(shiftAssignmentCompleted.status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/work-shift-assignments/${shiftAssignment.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 409);
  const cancellableShiftAssignment = await fetch(`${demo.url}/api/v1/work-shift-assignments`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `shift-assignment-cancel-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, shiftId: shift.id, workDate: "2026-06-11" }) });
  assert.equal(cancellableShiftAssignment.status, 201);
  const cancellableShift = await cancellableShiftAssignment.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/work-shift-assignments/${cancellableShift.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/work-shifts/${shift.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 200);

  const goalCreated = await fetch(`${demo.url}/api/v1/performance-goals`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `goal-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, title: "Synthetic delivery goal", dueDate: "2026-12-31" }) });
  assert.equal(goalCreated.status, 201);
  const goal = await goalCreated.json() as { id: string };
  const goalActive = await fetch(`${demo.url}/api/v1/performance-goals/${goal.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "ACTIVE", progressPercent: 50 }) });
  assert.equal(goalActive.status, 200);
  const goalIncomplete = await fetch(`${demo.url}/api/v1/performance-goals/${goal.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED" }) });
  assert.equal(goalIncomplete.status, 400);
  const goalCompleted = await fetch(`${demo.url}/api/v1/performance-goals/${goal.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED", progressPercent: 100 }) });
  assert.equal(goalCompleted.status, 200);
  assert.equal((await goalCompleted.json() as { progressPercent: number }).progressPercent, 100);
  assert.equal((await fetch(`${demo.url}/api/v1/performance-goals/${goal.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 409);
  const reviewCreated = await fetch(`${demo.url}/api/v1/performance-reviews`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `review-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, periodStart: "2026-01-01", periodEnd: "2026-06-30" }) });
  assert.equal(reviewCreated.status, 201);
  const review = await reviewCreated.json() as { id: string };
  const reviewSubmitted = await fetch(`${demo.url}/api/v1/performance-reviews/${review.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ rating: 4, feedback: "Synthetic review feedback", status: "SUBMITTED" }) });
  assert.equal(reviewSubmitted.status, 200);
  const reviewAcknowledged = await fetch(`${demo.url}/api/v1/performance-reviews/${review.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "ACKNOWLEDGED" }) });
  assert.equal(reviewAcknowledged.status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/performance-reviews/${review.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 409);

  const courseCreated = await fetch(`${demo.url}/api/v1/training-courses`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `course-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ code: `SMOKE-${startedAt}`, title: "Synthetic safety training" }) });
  assert.equal(courseCreated.status, 201);
  const course = await courseCreated.json() as { id: string };
  const sessionCreated = await fetch(`${demo.url}/api/v1/training-sessions`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `session-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ courseId: course.id, startsAt: "2027-01-10T09:00:00Z", endsAt: "2027-01-10T11:00:00Z", capacity: 1 }) });
  assert.equal(sessionCreated.status, 201);
  const trainingSession = await sessionCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/training-sessions/${trainingSession.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "OPEN" }) })).status, 200);
  const enrollmentCreated = await fetch(`${demo.url}/api/v1/training-enrollments`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `enrollment-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: trainingSession.id, employeeId: visibleBody.items[0]!.id }) });
  assert.equal(enrollmentCreated.status, 201);
  const enrollment = await enrollmentCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/training-enrollments/${enrollment.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/training-enrollments/${enrollment.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 409);
  assert.equal((await fetch(`${demo.url}/api/v1/training-sessions/${trainingSession.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/training-sessions/${trainingSession.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 409);
  assert.equal((await fetch(`${demo.url}/api/v1/training-courses/${course.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 200);
  const certificationCreated = await fetch(`${demo.url}/api/v1/training-certifications`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `certification-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, name: "Synthetic first aid", issuer: "Synthetic Institute", issuedAt: "2026-01-15", expiresAt: "2027-01-15" }) });
  assert.equal(certificationCreated.status, 201);
  const certification = await certificationCreated.json() as { id: string };
  const renewalCreated = await fetch(`${demo.url}/api/v1/training-certifications/${certification.id}/renewals`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `renewal-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ issuedAt: "2027-01-16", expiresAt: "2028-01-15" }) });
  assert.equal(renewalCreated.status, 201);
  const renewal = await renewalCreated.json() as { id: string };
  const renewalDetail = await fetch(`${demo.url}/api/v1/training-certifications/${certification.id}/renewals/${renewal.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(renewalDetail.status, 200);
  assert.equal((await renewalDetail.json() as { id: string }).id, renewal.id);
  const renewalList = await fetch(`${demo.url}/api/v1/training-certifications/${certification.id}/renewals`, { headers: headers(demo.operator, demo.organizationId) });
  assert.equal(renewalList.status, 200);
  assert.equal((await renewalList.json() as { length: number }).length, 1);
  assert.equal((await fetch(`${demo.url}/api/v1/training-certifications/${certification.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/training-certifications/${certification.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 409);
  const reportCreated = await fetch(`${demo.url}/api/v1/expense-reports`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `expense-report-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, title: "Synthetic client visit", currency: "EUR", receiptReference: "receipt://synthetic/expense-1" }) });
  assert.equal(reportCreated.status, 201);
  const report = await reportCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/expense-reports/${report.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "SUBMITTED" }) })).status, 400);
  const expenseItem = await fetch(`${demo.url}/api/v1/expense-reports/${report.id}/items`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `expense-item-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ category: "TRANSPORT", merchant: "Synthetic Rail", amountMinor: 4250, incurredOn: "2026-12-20" }) });
  assert.equal(expenseItem.status, 201);
  const item = await expenseItem.json() as { id: string };
  const submittedReport = await fetch(`${demo.url}/api/v1/expense-reports/${report.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "SUBMITTED" }) });
  assert.equal(submittedReport.status, 200);
  const approvedReport = await fetch(`${demo.url}/api/v1/expense-reports/${report.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED", accountingExportReference: "ACC-SMOKE-001" }) });
  assert.equal(approvedReport.status, 200);
  assert.equal((await approvedReport.json() as { approvedByMembershipId: string; accountingExportReference: string }).accountingExportReference, "ACC-SMOKE-001");
  assert.equal((await fetch(`${demo.url}/api/v1/expense-reports/${report.id}/items/${item.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ amountMinor: 5000 }) })).status, 409);
  assert.equal((await fetch(`${demo.url}/api/v1/expense-reports/${report.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "REIMBURSED" }) })).status, 200);
  const planCreated = await fetch(`${demo.url}/api/v1/workforce-plans`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `plan-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ year: 2027, budgetMinor: 25000000, plannedHeadcount: 12 }) });
  assert.equal(planCreated.status, 201);
  const workforcePlan = await planCreated.json() as { id: string };
  const openingCreated = await fetch(`${demo.url}/api/v1/workforce-plans/${workforcePlan.id}/openings`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `opening-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ title: "Synthetic support specialist", departmentName: "Support", targetDate: "2027-03-01" }) });
  assert.equal(openingCreated.status, 201);
  const opening = await openingCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/workforce-plans/${workforcePlan.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/workforce-plans/${workforcePlan.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ plannedHeadcount: 13 }) })).status, 409);
  assert.equal((await fetch(`${demo.url}/api/v1/workforce-plans/${workforcePlan.id}/openings/${opening.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "FILLED" }) })).status, 200);
  const successionCreated = await fetch(`${demo.url}/api/v1/succession-plans`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `succession-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ roleTitle: "Synthetic support lead", incumbentEmployeeId: visibleBody.items[0]!.id, readiness: "DEVELOPING", targetDate: "2027-12-31" }) });
  assert.equal(successionCreated.status, 201);
  const succession = await successionCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/succession-plans/${succession.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ readiness: "READY" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/succession-plans/${succession.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/succession-plans/${succession.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 409);
  const travelCreated = await fetch(`${demo.url}/api/v1/travel-requests`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `travel-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, purpose: "Synthetic client mission", origin: "Lyon", destination: "Paris", startDate: "2027-04-01", endDate: "2027-04-02", estimatedAmountMinor: 18000, currency: "EUR" }) });
  assert.equal(travelCreated.status, 201);
  const travel = await travelCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/travel-requests/${travel.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "SUBMITTED" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/travel-requests/${travel.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/travel-requests/${travel.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ destination: "Berlin" }) })).status, 409);
  const payrollConfigCreated = await fetch(`${demo.url}/api/v1/payroll-configurations`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `payroll-config-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ jurisdictionCode: "CD", providerCode: "synthetic-provider", rulesetVersion: "synthetic-v0", currency: "CDF", effectiveFrom: "2027-01-01" }) });
  assert.equal(payrollConfigCreated.status, 201);
  const payrollConfig = await payrollConfigCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/payroll-configurations/${payrollConfig.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "ACTIVE" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/payroll-configurations/${payrollConfig.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ providerCode: "another-provider" }) })).status, 409);
  const compensationCreated = await fetch(`${demo.url}/api/v1/compensation-records`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `compensation-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, kind: "BASE_SALARY", code: "BASE", label: "Synthetic base salary", amountMinor: 300000, currency: "EUR", frequency: "MONTHLY", effectiveFrom: "2027-01-01" }) });
  assert.equal(compensationCreated.status, 201);
  assert.equal((await fetch(`${demo.url}/api/v1/compensation-records`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `compensation-overlap-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, kind: "BASE_SALARY", code: "BASE", label: "Overlapping salary", amountMinor: 310000, currency: "EUR", frequency: "MONTHLY", effectiveFrom: "2027-01-15" }) })).status, 409);
  const payrollPeriodCreated = await fetch(`${demo.url}/api/v1/payroll-periods`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `payroll-period-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ configurationId: payrollConfig.id, periodStart: "2027-01-01", periodEnd: "2027-01-31" }) });
  assert.equal(payrollPeriodCreated.status, 201);
  const payrollPeriod = await payrollPeriodCreated.json() as { id: string };
  const payrollInputCreated = await fetch(`${demo.url}/api/v1/payroll-periods/${payrollPeriod.id}/inputs`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `payroll-input-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: visibleBody.items[0]!.id, kind: "BASE_SALARY", code: "BASE", label: "Synthetic base salary", amountMinor: 300000, currency: "EUR" }) });
  assert.equal(payrollInputCreated.status, 201);
  assert.equal((await fetch(`${demo.url}/api/v1/payroll-periods/${payrollPeriod.id}/calculate`, { method: "POST", headers: headers(demo.operator, demo.organizationId) })).status, 200);
  const payrollResults = await fetch(`${demo.url}/api/v1/payroll-periods/${payrollPeriod.id}/results`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(payrollResults.status, 200);
  const payrollResultsBody = await payrollResults.json() as { items: Array<{ id: string; status: string; blockedReason: string }> };
  assert.equal(payrollResultsBody.items[0]?.blockedReason, "jurisdiction_ruleset_not_configured");
  assert.equal((await fetch(`${demo.url}/api/v1/payroll-periods/${payrollPeriod.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "APPROVED" }) })).status, 409);
  assert.equal((await fetch(`${demo.url}/api/v1/payroll-periods/${payrollPeriod.id}/settlements`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `payroll-settlement-blocked-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ method: "BANK_TRANSFER", bankName: "Synthetic bank", externalReference: "BANK-SYNTH-001", totalAmountMinor: 300000, currency: "CDF", executedAt: "2027-02-01" }) })).status, 409);
  assert.equal((await fetch(`${demo.url}/api/v1/payroll-periods/${payrollPeriod.id}/results/${payrollResultsBody.items[0]!.id}/corrections`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `payroll-correction-blocked-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ kind: "ADJUSTMENT", reason: "Must be blocked", deltaNetMinor: 1 }) })).status, 409);
  assert.equal((await fetch(`${demo.url}/api/v1/payroll-periods/${payrollPeriod.id}/results/${payrollResultsBody.items[0]!.id}/payslip`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `payroll-payslip-blocked-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ objectKey: "s3://synthetic/payslip.pdf", sha256: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", contentType: "application/pdf", sizeBytes: 100 }) })).status, 409);
  const transferCreated = await fetch(`${demo.url}/api/v1/payroll-periods/${payrollPeriod.id}/transfers`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `payroll-transfer-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ direction: "EXPORT", providerCode: "synthetic-provider", payloadSha256: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" }) });
  assert.equal(transferCreated.status, 201);
  const transfer = await transferCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/payroll-periods/${payrollPeriod.id}/transfers`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `payroll-transfer-mismatch-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ direction: "IMPORT", providerCode: "other-provider" }) })).status, 422);
  assert.equal((await fetch(`${demo.url}/api/v1/payroll-periods/${payrollPeriod.id}/transfers/${transfer.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "SENT" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/payroll-configurations`, { headers: headers(demo.operator, demo.otherOrganizationId) })).status, 403);
  const bulkCreated = await fetch(`${demo.url}/api/v1/bulk-jobs`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `bulk-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ kind: "IMPORT", resourceType: "employees" }) });
  assert.equal(bulkCreated.status, 201);
  const bulk = await bulkCreated.json() as { id: string };
  const invalidCsv = `employeeNumber,firstName,lastName,establishmentId,departmentId,positionId,email\nBULK-BAD-${startedAt},Bulk,Bad,${demo.north},${demo.departmentId},${demo.positionId},not-an-email\n`;
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${bulk.id}/input`, { method: "PUT", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "text/csv" }, body: invalidCsv })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${bulk.id}/preview`, { method: "POST", headers: headers(demo.operator, demo.organizationId) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${bulk.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "SUCCEEDED", processedCount: 2, errorCount: 1 }) })).status, 409);
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${bulk.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "QUEUED" }) })).status, 409);
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${bulk.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 200);
  const executableBulkCreated = await fetch(`${demo.url}/api/v1/bulk-jobs`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `bulk-executable-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ kind: "IMPORT", resourceType: "employees" }) });
  assert.equal(executableBulkCreated.status, 201);
  const executableBulk = await executableBulkCreated.json() as { id: string };
  const validCsv = `employeeNumber,firstName,lastName,establishmentId,departmentId,positionId,email\nBULK-GOOD-${startedAt},Bulk,Good,${demo.north},${demo.departmentId},${demo.positionId},bulk-${startedAt}@example.com\n`;
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${executableBulk.id}/input`, { method: "PUT", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "text/csv" }, body: validCsv })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${executableBulk.id}/preview`, { method: "POST", headers: headers(demo.operator, demo.organizationId) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${executableBulk.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "QUEUED" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${executableBulk.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "RUNNING" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${executableBulk.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "FAILED", errorCount: 0 }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${executableBulk.id}/rollback`, { method: "POST", headers: headers(demo.operator, demo.organizationId) })).status, 409);
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${executableBulk.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 409);
  const contractBulkCreated = await fetch(`${demo.url}/api/v1/bulk-jobs`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `bulk-contract-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ kind: "IMPORT", resourceType: "contracts" }) });
  assert.equal(contractBulkCreated.status, 201);
  const contractBulk = await contractBulkCreated.json() as { id: string };
  const invalidContractCsv = `employeeNumber,type,startDate,endDate\nUNKNOWN-${startedAt},PERMANENT,2027-01-01,\n`;
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${contractBulk.id}/input`, { method: "PUT", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "text/csv" }, body: invalidContractCsv })).status, 200);
  const contractPreview = await fetch(`${demo.url}/api/v1/bulk-jobs/${contractBulk.id}/preview`, { method: "POST", headers: headers(demo.operator, demo.organizationId) });
  assert.equal(contractPreview.status, 200);
  assert.equal((await contractPreview.json() as { errorCount: number }).errorCount, 1);
  assert.equal((await fetch(`${demo.url}/api/v1/bulk-jobs/${contractBulk.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 200);
  const webhookCreated = await fetch(`${demo.url}/api/v1/webhook-subscriptions`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `webhook-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ endpointUrl: "https://hooks.example.invalid/siper", eventTypes: ["siper.employee.updated"], signingKeyReference: "vault://synthetic/webhook-key" }) });
  assert.equal(webhookCreated.status, 201);
  const webhook = await webhookCreated.json() as { id: string };
  const deliveryEventId = `00000000-0000-4000-8000-${String(startedAt).slice(-12).padStart(12, "0")}`;
  const deliveryCreated = await fetch(`${demo.url}/api/v1/webhook-subscriptions/${webhook.id}/deliveries`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `delivery-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ eventId: deliveryEventId, eventType: "siper.employee.updated", payloadSha256: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", signature: "hmac-sha256:synthetic" }) });
  assert.equal(deliveryCreated.status, 201);
  const delivery = await deliveryCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/webhook-subscriptions/${webhook.id}/deliveries/${delivery.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "FAILED", lastError: "Synthetic endpoint unavailable" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/webhook-subscriptions/${webhook.id}/deliveries/${delivery.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "PENDING" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/webhook-subscriptions/${webhook.id}/deliveries/${delivery.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "DELIVERED" }) })).status, 200);
  const holdCreated = await fetch(`${demo.url}/api/v1/legal-holds`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `hold-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ name: `Synthetic hold ${startedAt}`, reason: "Synthetic litigation preservation", scope: { employeeId: visibleBody.items[0]!.id } }) });
  assert.equal(holdCreated.status, 201);
  const hold = await holdCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/compliance-requests`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `delete-held-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ subjectReference: visibleBody.items[0]!.id, employeeId: visibleBody.items[0]!.id, kind: "DELETE", reason: "Should be blocked by hold" }) })).status, 409);
  const accessRequestCreated = await fetch(`${demo.url}/api/v1/compliance-requests`, { method: "POST", headers: { ...headers(demo.operator, demo.organizationId, `access-request-${startedAt}`), "Content-Type": "application/json" }, body: JSON.stringify({ subjectReference: visibleBody.items[0]!.id, employeeId: visibleBody.items[0]!.id, kind: "ACCESS", reason: "Synthetic access request" }) });
  assert.equal(accessRequestCreated.status, 201);
  const accessRequest = await accessRequestCreated.json() as { id: string };
  assert.equal((await fetch(`${demo.url}/api/v1/compliance-requests/${accessRequest.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED" }) })).status, 409);
  assert.equal((await fetch(`${demo.url}/api/v1/compliance-requests/${accessRequest.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "IN_PROGRESS" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/compliance-requests/${accessRequest.id}`, { method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ status: "COMPLETED", completionReference: "synthetic-export-001" }) })).status, 200);
  assert.equal((await fetch(`${demo.url}/api/v1/legal-holds/${hold.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) })).status, 200);

  const dependentPayload = { employeeId: visibleBody.items[0]!.id, firstName: "Alex", lastName: "Smoke", relation: "CHILD", birthDate: "2018-04-02", isEligible: true };
  const dependentKey = `dependent-${startedAt}`;
  const dependentHeaders = headers(demo.operator, demo.organizationId, dependentKey);
  const dependentCreated = await fetch(`${demo.url}/api/v1/dependents`, {
    method: "POST", headers: { ...dependentHeaders, "Content-Type": "application/json" }, body: JSON.stringify(dependentPayload)
  });
  assert.equal(dependentCreated.status, 201);
  const dependent = await dependentCreated.json() as { id: string };
  const dependentDetail = await fetch(`${demo.url}/api/v1/dependents/${dependent.id}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(dependentDetail.status, 200);
  const dependentList = await fetch(`${demo.url}/api/v1/dependents?employeeId=${dependentPayload.employeeId}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(dependentList.status, 200);
  const dependentItems = await dependentList.json() as { items: Array<{ id: string; birthDate: string | null }> };
  assert.equal(dependentItems.items.find(item => item.id === dependent.id)?.birthDate, "2018-04-02");
  const dependentUpdated = await fetch(`${demo.url}/api/v1/dependents/${dependent.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ isEligible: false })
  });
  assert.equal(dependentUpdated.status, 200);
  assert.equal((await dependentUpdated.json() as { isEligible: boolean }).isEligible, false);

  const summaryResponse = await fetch(`${demo.url}/api/v1/reports/workforce-summary`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(summaryResponse.status, 200);
  const summary = await summaryResponse.json() as { employeeCount: number; activeContracts: number; pendingLeaveRequests: number; eligibleDependents: number };
  assert.ok(summary.employeeCount >= 1);
  assert.ok(summary.activeContracts >= 0);
  assert.ok(summary.pendingLeaveRequests >= 0);
  assert.ok(summary.eligibleDependents >= 0);

  const deniedWrite = await fetch(`${demo.url}/api/v1/employees`, {
    method: "POST", headers: { ...reader, "Content-Type": "application/json", "Idempotency-Key": "reader-create" },
    body: JSON.stringify({ employeeNumber: "CI-DENIED", firstName: "CI", lastName: "Denied", establishmentId: demo.north })
  });
  assert.equal(deniedWrite.status, 403);

  const key = `ci-${startedAt}`;
  const payload = { employeeNumber: `CI-${startedAt}`, firstName: "CI", lastName: "Smoke", establishmentId: demo.south, departmentId: demo.departmentId, positionId: demo.positionId };
  const operator = headers(demo.operator, demo.organizationId, key);
  const created = await fetch(`${demo.url}/api/v1/employees`, { method: "POST", headers: { ...operator, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  assert.equal(created.status, 201);
  const createdBody = await created.json() as { id: string };
  assert.match(createdBody.id, /^[0-9a-f-]{36}$/i);

  const replay = await fetch(`${demo.url}/api/v1/employees`, { method: "POST", headers: { ...operator, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  assert.equal(replay.status, 201);
  assert.deepEqual(await replay.json(), createdBody);

  const conflict = await fetch(`${demo.url}/api/v1/employees`, { method: "POST", headers: { ...operator, "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, lastName: "Changed" }) });
  assert.equal(conflict.status, 409);

  const crossOrganization = await fetch(`${demo.url}/api/v1/employees`, { headers: headers(demo.operator, demo.otherOrganizationId) });
  assert.equal(crossOrganization.status, 403);

  const membershipPayload = {
    issuer: demo.issuer, subject: `ci-member-${startedAt}`, kind: "HUMAN", active: false,
    allEstablishments: false, establishmentIds: [demo.north], permissions: ["hr:employees:read"]
  };
  const membershipKey = `membership-${startedAt}`;
  const adminHeaders = headers(demo.operator, demo.organizationId, membershipKey);
  const membershipCreated = await fetch(`${demo.url}/api/v1/memberships`, {
    method: "POST", headers: { ...adminHeaders, "Content-Type": "application/json" }, body: JSON.stringify(membershipPayload)
  });
  assert.equal(membershipCreated.status, 201);
  const membership = await membershipCreated.json() as { id: string };
  const membershipDetail = await fetch(`${demo.url}/api/v1/memberships/${membership.id}`, { headers: headers(demo.operator, demo.organizationId) });
  assert.equal(membershipDetail.status, 200);
  const membershipReplay = await fetch(`${demo.url}/api/v1/memberships`, {
    method: "POST", headers: { ...adminHeaders, "Content-Type": "application/json" }, body: JSON.stringify(membershipPayload)
  });
  assert.equal(membershipReplay.status, 201);
  assert.deepEqual(await membershipReplay.json(), membership);

  const membershipList = await fetch(`${demo.url}/api/v1/memberships`, { headers: headers(demo.operator, demo.organizationId) });
  assert.equal(membershipList.status, 200);
  const membershipItems = await membershipList.json() as { items: Array<{ id: string; active: boolean; subject: string; establishmentIds: string[] }> };
  const createdMembership = membershipItems.items.find(item => item.id === membership.id);
  assert.ok(createdMembership);
  assert.equal(createdMembership.active, false);
  assert.equal(createdMembership.subject, membershipPayload.subject);
  assert.deepEqual(createdMembership.establishmentIds, [demo.north]);

  const activated = await fetch(`${demo.url}/api/v1/memberships/${membership.id}`, {
    method: "PATCH", headers: { ...headers(demo.operator, demo.organizationId), "Content-Type": "application/json" }, body: JSON.stringify({ active: true })
  });
  assert.equal(activated.status, 200);
  assert.equal((await activated.json() as { active: boolean }).active, true);

  const deletedAttendance = await fetch(`${demo.url}/api/v1/attendance/${attendance.id}`, {
    method: "DELETE", headers: headers(demo.operator, demo.organizationId)
  });
  assert.equal(deletedAttendance.status, 200);
  assert.ok((await deletedAttendance.json() as { deletedAt: string | null }).deletedAt);
  const attendanceAfterDelete = await fetch(`${demo.url}/api/v1/attendance?dateFrom=2026-02-01&dateTo=2026-02-01`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(attendanceAfterDelete.status, 200);
  assert.equal((await attendanceAfterDelete.json() as { items: Array<{ id: string }> }).items.some(item => item.id === attendance.id), false);
  const repeatedAttendanceDelete = await fetch(`${demo.url}/api/v1/attendance/${attendance.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) });
  assert.equal(repeatedAttendanceDelete.status, 409);

  const deletedLeave = await fetch(`${demo.url}/api/v1/leave-requests/${leave.id}`, {
    method: "DELETE", headers: headers(demo.operator, demo.organizationId)
  });
  assert.equal(deletedLeave.status, 200);
  assert.equal((await deletedLeave.json() as { status: string }).status, "CANCELLED");

  const deletedDependent = await fetch(`${demo.url}/api/v1/dependents/${dependent.id}`, {
    method: "DELETE", headers: headers(demo.operator, demo.organizationId)
  });
  assert.equal(deletedDependent.status, 200);
  assert.ok((await deletedDependent.json() as { deletedAt: string | null }).deletedAt);
  const dependentAfterDelete = await fetch(`${demo.url}/api/v1/dependents?employeeId=${dependentPayload.employeeId}`, { headers: headers(demo.reader, demo.organizationId) });
  assert.equal(dependentAfterDelete.status, 200);
  assert.equal((await dependentAfterDelete.json() as { items: Array<{ id: string }> }).items.some(item => item.id === dependent.id), false);

  const deletedContract = await fetch(`${demo.url}/api/v1/contracts/${contract.id}`, {
    method: "DELETE", headers: headers(demo.operator, demo.organizationId)
  });
  assert.equal(deletedContract.status, 200);
  assert.equal((await deletedContract.json() as { status: string }).status, "TERMINATED");
  const repeatedContractDelete = await fetch(`${demo.url}/api/v1/contracts/${contract.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) });
  assert.equal(repeatedContractDelete.status, 409);

  const deletedEmployee = await fetch(`${demo.url}/api/v1/employees/${createdBody.id}`, {
    method: "DELETE", headers: headers(demo.operator, demo.organizationId)
  });
  assert.equal(deletedEmployee.status, 200);
  const deletedEmployeeBody = await deletedEmployee.json() as { status: string; archivedAt: string | null };
  assert.equal(deletedEmployeeBody.status, "INACTIVE");
  assert.ok(deletedEmployeeBody.archivedAt);
  const employeesAfterDelete = await fetch(`${demo.url}/api/v1/employees?establishmentId=${demo.south}`, { headers: headers(demo.operator, demo.organizationId) });
  assert.equal(employeesAfterDelete.status, 200);
  assert.equal((await employeesAfterDelete.json() as { items: Array<{ id: string }> }).items.some(item => item.id === createdBody.id), false);

  const deletedMembership = await fetch(`${demo.url}/api/v1/memberships/${membership.id}`, {
    method: "DELETE", headers: headers(demo.operator, demo.organizationId)
  });
  assert.equal(deletedMembership.status, 200);
  assert.equal((await deletedMembership.json() as { active: boolean }).active, false);
  const repeatedMembershipDelete = await fetch(`${demo.url}/api/v1/memberships/${membership.id}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) });
  assert.equal(repeatedMembershipDelete.status, 409);

  for (const [kind, resourceId] of [["establishments", demo.south], ["departments", demo.departmentId], ["positions", demo.positionId]] as const) {
    const deletedCatalog = await fetch(`${demo.url}/api/v1/${kind}/${resourceId}`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) });
    assert.equal(deletedCatalog.status, 200);
    assert.equal((await deletedCatalog.json() as { active: boolean }).active, false);
    const catalogAfterDelete = await fetch(`${demo.url}/api/v1/${kind}`, { headers: headers(demo.operator, demo.organizationId) });
    assert.equal(catalogAfterDelete.status, 200);
    assert.equal((await catalogAfterDelete.json() as { items: Array<{ id: string }> }).items.some(item => item.id === resourceId), false);
  }

  const deletedOrganization = await fetch(`${demo.url}/api/v1/organization`, { method: "DELETE", headers: headers(demo.operator, demo.organizationId) });
  assert.equal(deletedOrganization.status, 200);
  assert.equal((await deletedOrganization.json() as { active: boolean }).active, false);
  console.log("SIPER smoke checks passed");
} finally {
  stop();
  await rm(objectRoot, { recursive: true, force: true });
}

import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { rm } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { getObject, putObject } from "../src/object-storage.js";
import { rollbackBulkImport } from "../src/bulk-processing.js";

const db = new PrismaClient();
const objectRoot = `.siper-worker-smoke-${process.pid}`;
process.env.SIPER_OBJECT_ROOT = objectRoot;
process.env.SIPER_OBJECT_ENCRYPTION_KEY = "22".repeat(32);
const secretReference = `worker-smoke-${randomUUID()}`;
const secret = "worker-smoke-secret";
const secretEnvName = `SIPER_WEBHOOK_SECRET_${createHash("sha256").update(secretReference).digest("hex").slice(0, 24).toUpperCase()}`;
process.env[secretEnvName] = secret;

const bodies: string[] = [];
const receivedSignatures: string[] = [];
let server: Server | undefined;
const organizationId = randomUUID();
const subscriptionId = randomUUID();
const failingSubscriptionId = randomUUID();
const eventId = randomUUID();
const establishmentId = randomUUID();
const importJobId = randomUUID();
const exportJobId = randomUUID();
const contractImportJobId = randomUUID();
const contractExportJobId = randomUUID();
const attendanceImportJobId = randomUUID();
const attendanceExportJobId = randomUUID();
const workerEmployeeNumber = `WORKER-BULK-${Date.now()}`;
const contractEmployeeNumber = `WORKER-CONTRACT-${Date.now()}`;

try {
  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", chunk => chunks.push(Buffer.from(chunk)));
    request.on("end", () => {
      const requestBody = Buffer.concat(chunks).toString("utf8");
      bodies.push(requestBody);
      receivedSignatures.push(request.headers["x-siper-signature"] as string);
      response.writeHead(request.url === "/fail" ? 500 : 202).end();
    });
  });
  await new Promise<void>(resolve => server!.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address !== "string");

  await db.organization.create({ data: { id: organizationId, name: "Worker smoke organization" } });
  await db.establishment.create({ data: { id: establishmentId, organizationId, name: "Worker smoke site" } });
  await db.employee.create({ data: { id: randomUUID(), organizationId, employeeNumber: contractEmployeeNumber, firstName: "Contract", lastName: "Target", establishmentId } });
  await db.webhookSubscription.create({ data: {
    id: subscriptionId,
    organizationId,
    endpointUrl: `http://127.0.0.1:${address.port}`,
    eventTypes: ["employee.created"],
    signingKeyReference: secretReference
  } });
  await db.webhookSubscription.create({ data: {
    id: failingSubscriptionId,
    organizationId,
    endpointUrl: `http://127.0.0.1:${address.port}/fail`,
    eventTypes: ["employee.created"],
    signingKeyReference: secretReference
  } });
  const payload = { employeeId: randomUUID(), source: "worker-smoke" };
  await db.outboxEvent.create({ data: {
    id: eventId,
    organizationId,
    eventType: "employee.created",
    aggregateType: "Employee",
    aggregateId: payload.employeeId,
    payload
  } });
  await putObject(`bulk/${organizationId}/${importJobId}/input.csv`, Buffer.from(`employeeNumber,firstName,lastName,establishmentId\n${workerEmployeeNumber},Worker,Bulk,${establishmentId}\n`));
  await db.bulkJob.create({ data: { id: importJobId, organizationId, kind: "IMPORT", resourceType: "employees", status: "QUEUED", inputObjectKey: `bulk/${organizationId}/${importJobId}/input.csv`, rowCount: 1, requestedByMembershipId: randomUUID() } });
  await db.bulkJob.create({ data: { id: exportJobId, organizationId, kind: "EXPORT", resourceType: "employees", status: "QUEUED", requestedByMembershipId: randomUUID() } });
  await putObject(`bulk/${organizationId}/${contractImportJobId}/input.csv`, Buffer.from(`employeeNumber,type,startDate,endDate\n${contractEmployeeNumber},PERMANENT,2026-01-01,\n`));
  await db.bulkJob.create({ data: { id: contractImportJobId, organizationId, kind: "IMPORT", resourceType: "contracts", status: "QUEUED", inputObjectKey: `bulk/${organizationId}/${contractImportJobId}/input.csv`, rowCount: 1, requestedByMembershipId: randomUUID() } });
  await db.bulkJob.create({ data: { id: contractExportJobId, organizationId, kind: "EXPORT", resourceType: "contracts", status: "QUEUED", requestedByMembershipId: randomUUID() } });
  await putObject(`bulk/${organizationId}/${attendanceImportJobId}/input.csv`, Buffer.from(`employeeNumber,date,status,note\n${contractEmployeeNumber},2026-02-01,PRESENT,Worker smoke attendance\n`));
  await db.bulkJob.create({ data: { id: attendanceImportJobId, organizationId, kind: "IMPORT", resourceType: "attendance", status: "QUEUED", inputObjectKey: `bulk/${organizationId}/${attendanceImportJobId}/input.csv`, rowCount: 1, requestedByMembershipId: randomUUID() } });
  await db.bulkJob.create({ data: { id: attendanceExportJobId, organizationId, kind: "EXPORT", resourceType: "attendance", status: "QUEUED", requestedByMembershipId: randomUUID() } });

  const worker = await import("../src/worker.js");
  const result = await worker.runWorkerOnce();
  assert.deepEqual(result, { outbox: 1, webhooks: 2, bulk: 6, expiredSessions: 0 });
  assert.equal(bodies.length, 2);
  assert.deepEqual(JSON.parse(bodies[0]!), payload);
  assert(receivedSignatures.some((signature, index) => signature === `sha256=${createHmac("sha256", secret).update(bodies[index]!).digest("hex")}`));

  const outbox = await db.outboxEvent.findUniqueOrThrow({ where: { id: eventId } });
  const delivery = await db.webhookDelivery.findFirstOrThrow({ where: { organizationId, subscriptionId, eventId } });
  const failedDelivery = await db.webhookDelivery.findFirstOrThrow({ where: { organizationId, subscriptionId: failingSubscriptionId, eventId } });
  assert.equal(outbox.status, "DELIVERED");
  assert.equal(delivery.status, "DELIVERED");
  assert.equal(delivery.attempts, 1);
  assert.equal(failedDelivery.status, "FAILED");
  assert.equal(failedDelivery.attempts, 1);
  assert.equal(failedDelivery.lockedAt, null);
  const importedJob = await db.bulkJob.findUniqueOrThrow({ where: { id: importJobId } });
  assert.equal(importedJob.status, "SUCCEEDED");
  assert.equal(importedJob.processedCount, 1);
  assert(await db.employee.findFirst({ where: { organizationId, employeeNumber: workerEmployeeNumber } }));
  const rollback = await db.$transaction(tx => rollbackBulkImport(tx, organizationId, importJobId));
  assert.equal(rollback.rollbackReference, `bulk:${importJobId}:rolled-back`);
  const rolledBackEmployee = await db.employee.findFirstOrThrow({ where: { organizationId, employeeNumber: workerEmployeeNumber } });
  assert.equal(rolledBackEmployee.status, "INACTIVE");
  assert(rolledBackEmployee.archivedAt);
  const importedContractJob = await db.bulkJob.findUniqueOrThrow({ where: { id: contractImportJobId } });
  assert.equal(importedContractJob.status, "SUCCEEDED");
  const importedContract = await db.contract.findFirstOrThrow({ where: { organizationId, employee: { employeeNumber: contractEmployeeNumber } } });
  const contractRollback = await db.$transaction(tx => rollbackBulkImport(tx, organizationId, contractImportJobId));
  assert.equal(contractRollback.rollbackReference, `bulk:${contractImportJobId}:rolled-back`);
  const rolledBackContract = await db.contract.findUniqueOrThrow({ where: { id: importedContract.id } });
  assert.equal(rolledBackContract.status, "TERMINATED");
  const importedAttendanceJob = await db.bulkJob.findUniqueOrThrow({ where: { id: attendanceImportJobId } });
  assert.equal(importedAttendanceJob.status, "SUCCEEDED");
  const importedAttendance = await db.attendance.findFirstOrThrow({ where: { organizationId, employee: { employeeNumber: contractEmployeeNumber }, date: new Date("2026-02-01T00:00:00.000Z") } });
  const attendanceRollback = await db.$transaction(tx => rollbackBulkImport(tx, organizationId, attendanceImportJobId));
  assert.equal(attendanceRollback.rollbackReference, `bulk:${attendanceImportJobId}:rolled-back`);
  const rolledBackAttendance = await db.attendance.findUniqueOrThrow({ where: { id: importedAttendance.id } });
  assert(rolledBackAttendance.deletedAt);
  const exportedJob = await db.bulkJob.findUniqueOrThrow({ where: { id: exportJobId } });
  assert.equal(exportedJob.status, "SUCCEEDED");
  assert(exportedJob.outputObjectKey);
  assert((await getObject(exportedJob.outputObjectKey)).toString().includes(workerEmployeeNumber));
  const contractExportedJob = await db.bulkJob.findUniqueOrThrow({ where: { id: contractExportJobId } });
  assert.equal(contractExportedJob.status, "SUCCEEDED");
  assert(contractExportedJob.outputObjectKey);
  assert((await getObject(contractExportedJob.outputObjectKey)).toString().includes(contractEmployeeNumber));
  const attendanceExportedJob = await db.bulkJob.findUniqueOrThrow({ where: { id: attendanceExportJobId } });
  assert.equal(attendanceExportedJob.status, "SUCCEEDED");
  assert(attendanceExportedJob.outputObjectKey);
  assert((await getObject(attendanceExportedJob.outputObjectKey)).toString().includes(contractEmployeeNumber));
  console.log("worker smoke: outbox, webhook delivery and executable employee/contract/attendance CSV import/export/rollback passed");
} finally {
  await db.bulkJobError.deleteMany({ where: { organizationId } });
  await db.bulkJobMutation.deleteMany({ where: { organizationId } });
  await db.bulkJob.deleteMany({ where: { organizationId } });
  await db.attendance.deleteMany({ where: { organizationId } });
  await db.contract.deleteMany({ where: { organizationId } });
  await db.employee.deleteMany({ where: { organizationId } });
  await db.establishment.deleteMany({ where: { organizationId } });
  await db.webhookDelivery.deleteMany({ where: { organizationId } });
  await db.outboxEvent.deleteMany({ where: { organizationId } });
  await db.webhookSubscription.deleteMany({ where: { organizationId } });
  await db.organization.deleteMany({ where: { id: organizationId } });
  if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
  await db.$disconnect();
  await rm(objectRoot, { recursive: true, force: true });
}

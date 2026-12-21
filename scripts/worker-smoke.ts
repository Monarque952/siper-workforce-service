import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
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

  const worker = await import("../src/worker.js");
  const result = await worker.runWorkerOnce();
  assert.deepEqual(result, { outbox: 1, webhooks: 2 });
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
  console.log("worker smoke: outbox claim, fan-out, signature, retry state and delivery leases passed");
} finally {
  await db.webhookDelivery.deleteMany({ where: { organizationId } });
  await db.outboxEvent.deleteMany({ where: { organizationId } });
  await db.webhookSubscription.deleteMany({ where: { organizationId } });
  await db.organization.deleteMany({ where: { id: organizationId } });
  if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
  await db.$disconnect();
}

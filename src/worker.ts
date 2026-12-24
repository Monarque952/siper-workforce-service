import { createHash, createHmac, randomUUID } from "node:crypto";
import { PrismaClient, Prisma } from "@prisma/client";
import { processBulkJobs } from "./bulk-processing.js";
import { cleanupExpiredLocalSessions } from "./auth.js";

const db = new PrismaClient();
const intervalMs = Number(process.env.SIPER_WORKER_INTERVAL_MS ?? 5000);
const maxAttempts = Number(process.env.SIPER_WEBHOOK_MAX_ATTEMPTS ?? 5);
const batchSize = Number(process.env.SIPER_WORKER_BATCH_SIZE ?? 25);

type OutboxRow = { id: string; organizationId: string; eventType: string; payload: Prisma.JsonValue; attempts: number };
type DeliveryRow = { id: string; organizationId: string; subscriptionId: string; eventId: string; eventType: string; payload: Prisma.JsonValue | null; payloadSha256: string; signature: string | null; attempts: number; endpointUrl: string; signingKeyReference: string };

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const backoff = (attempt: number) => new Date(Date.now() + Math.min(60 * 60_000, 1_000 * 2 ** Math.max(0, attempt - 1)));
const secretEnvName = (reference: string) => `SIPER_WEBHOOK_SECRET_${sha256(reference).slice(0, 24).toUpperCase()}`;
const payloadText = (payload: Prisma.JsonValue) => JSON.stringify(payload);

async function claimOutbox(): Promise<OutboxRow[]> {
  return db.$queryRaw<OutboxRow[]>(Prisma.sql`
    UPDATE "OutboxEvent"
    SET "status" = 'PROCESSING'::"OutboxStatus", "attempts" = "attempts" + 1, "lockedAt" = CURRENT_TIMESTAMP
    WHERE "id" IN (
      SELECT "id" FROM "OutboxEvent"
      WHERE ("status" IN ('PENDING'::"OutboxStatus", 'FAILED'::"OutboxStatus")
        OR ("status" = 'PROCESSING'::"OutboxStatus" AND "lockedAt" < CURRENT_TIMESTAMP - INTERVAL '5 minutes'))
        AND "nextAttemptAt" <= CURRENT_TIMESTAMP
        AND "attempts" < ${maxAttempts}
      ORDER BY "createdAt", "id" FOR UPDATE SKIP LOCKED LIMIT ${batchSize}
    )
    RETURNING "id", "organizationId", "eventType", "payload", "attempts"
  `);
}

async function publishOutbox(row: OutboxRow) {
  const subscriptions = await db.webhookSubscription.findMany({
    where: { organizationId: row.organizationId, status: "ACTIVE", OR: [{ eventTypes: { has: row.eventType } }, { eventTypes: { has: "*" } }] },
    select: { id: true }
  });
  const serialized = payloadText(row.payload);
  if (subscriptions.length) {
    await db.webhookDelivery.createMany({
      data: subscriptions.map(subscription => ({
        id: randomUUID(), organizationId: row.organizationId, subscriptionId: subscription.id, eventId: row.id,
        eventType: row.eventType, payload: row.payload === null ? Prisma.JsonNull : row.payload as Prisma.InputJsonValue, payloadSha256: sha256(serialized)
      })),
      skipDuplicates: true
    });
  }
  await db.outboxEvent.update({ where: { id: row.id }, data: { status: "DELIVERED", deliveredAt: new Date(), lockedAt: null } });
}

async function failOutbox(row: OutboxRow, error: unknown) {
  const message = error instanceof Error ? error.message.slice(0, 500) : "outbox_delivery_failed";
  await db.outboxEvent.update({ where: { id: row.id }, data: { status: "FAILED", lastError: message, nextAttemptAt: backoff(row.attempts), lockedAt: null } });
}

async function processOutbox() {
  const rows = await claimOutbox();
  for (const row of rows) {
    try { await publishOutbox(row); } catch (error) { await failOutbox(row, error); }
  }
  return rows.length;
}

async function deliver(row: DeliveryRow) {
  if (!row.payload) throw new Error("webhook_payload_missing");
  const secret = process.env[secretEnvName(row.signingKeyReference)];
  if (!secret) throw new Error("webhook_signing_secret_missing");
  const body = payloadText(row.payload);
  const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  const response = await fetch(row.endpointUrl, { method: "POST", headers: { "content-type": "application/json", "x-siper-event-id": row.eventId, "x-siper-event-type": row.eventType, "x-siper-signature": signature }, body, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`webhook_http_${response.status}`);
  await db.webhookDelivery.update({ where: { id: row.id }, data: { status: "DELIVERED", attempts: { increment: 1 }, signature, deliveredAt: new Date(), lastError: null, lockedAt: null } });
}

async function failDelivery(row: DeliveryRow, error: unknown) {
  const attempts = row.attempts + 1;
  const message = error instanceof Error ? error.message.slice(0, 500) : "webhook_delivery_failed";
  await db.webhookDelivery.update({ where: { id: row.id }, data: { status: attempts >= maxAttempts ? "EXHAUSTED" : "FAILED", attempts, nextAttemptAt: backoff(attempts), lastError: message, lockedAt: null } });
}

async function processWebhookDeliveries() {
  const claimed = await db.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    UPDATE "WebhookDelivery"
    SET "lockedAt" = CURRENT_TIMESTAMP
    WHERE "id" IN (
      SELECT d."id" FROM "WebhookDelivery" d
      INNER JOIN "WebhookSubscription" s ON s."organizationId" = d."organizationId" AND s."id" = d."subscriptionId"
      WHERE d."status" = 'PENDING'::"WebhookDeliveryStatus"
        AND d."nextAttemptAt" <= CURRENT_TIMESTAMP
        AND s."status" = 'ACTIVE'::"WebhookSubscriptionStatus"
        AND (d."lockedAt" IS NULL OR d."lockedAt" < CURRENT_TIMESTAMP - INTERVAL '5 minutes')
      ORDER BY d."nextAttemptAt", d."id" FOR UPDATE SKIP LOCKED LIMIT ${batchSize}
    )
    RETURNING "id"
  `);
  if (!claimed.length) return 0;
  const rows = await db.webhookDelivery.findMany({
    where: { id: { in: claimed.map(row => row.id) } },
    orderBy: [{ nextAttemptAt: "asc" }, { id: "asc" }], take: batchSize,
    select: { id: true, organizationId: true, subscriptionId: true, eventId: true, eventType: true, payload: true, payloadSha256: true, signature: true, attempts: true, subscription: { select: { endpointUrl: true, signingKeyReference: true } } }
  });
  for (const row of rows) {
    const delivery: DeliveryRow = { ...row, endpointUrl: row.subscription.endpointUrl, signingKeyReference: row.subscription.signingKeyReference };
    try { await deliver(delivery); } catch (error) { await failDelivery(delivery, error); }
  }
  return rows.length;
}

export async function runWorkerOnce() {
  const outbox = await processOutbox();
  const webhooks = await processWebhookDeliveries();
  const bulk = await processBulkJobs(db, batchSize);
  const expiredSessions = (await cleanupExpiredLocalSessions(db)).count;
  return { outbox, webhooks, bulk, expiredSessions };
}

export async function disconnectWorker() {
  await db.$disconnect();
}

async function startWorker() {
  if (process.env.SIPER_WORKER_ONCE === "1") {
    console.log(JSON.stringify(await runWorkerOnce()));
    return;
  }
  const tick = async () => {
    try { await runWorkerOnce(); }
    catch (error) { console.error(error instanceof Error ? error.message : "worker_tick_failed"); }
  };
  await tick();
  setInterval(() => void tick(), intervalMs);
}

if (process.env.SIPER_WORKER_AUTOSTART === "1") {
  try { await startWorker(); }
  finally { if (process.env.SIPER_WORKER_ONCE === "1") await disconnectWorker(); }
}

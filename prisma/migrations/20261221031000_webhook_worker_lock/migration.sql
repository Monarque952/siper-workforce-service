ALTER TABLE "WebhookDelivery" ADD COLUMN "lockedAt" TIMESTAMP(3);

CREATE INDEX "WebhookDelivery_status_nextAttemptAt_lockedAt_id_idx"
ON "WebhookDelivery"("status", "nextAttemptAt", "lockedAt", "id");

import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { Principal } from "./auth.js";

type Db = Prisma.TransactionClient;

export type MutationAudit = {
  principal: Principal;
  organizationId: string;
  membershipId: string;
  correlationId: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
};

/** Writes audit and outbox rows in the same transaction as the business change. */
export async function recordMutation(db: Db, audit: MutationAudit) {
  const payload = {
    eventId: randomUUID(),
    organizationId: audit.organizationId,
    membershipId: audit.membershipId,
    action: audit.action,
    resourceType: audit.resourceType,
    resourceId: audit.resourceId ?? null,
    correlationId: audit.correlationId
  };

  await db.auditEvent.create({
    data: {
      organizationId: audit.organizationId,
      actorIssuer: audit.principal.issuer,
      actorSubject: audit.principal.subject,
      actorKind: audit.principal.kind,
      action: audit.action,
      resourceType: audit.resourceType,
      resourceId: audit.resourceId ?? null,
      correlationId: audit.correlationId,
      metadata: audit.metadata
    }
  });
  await db.outboxEvent.create({
    data: {
      organizationId: audit.organizationId,
      eventType: `siper.${audit.resourceType}.${audit.action}`,
      aggregateType: audit.resourceType,
      aggregateId: audit.resourceId ?? null,
      payload
    }
  });
}

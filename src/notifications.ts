import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { ApiError } from "./errors.js";
import type { Access } from "./workforce.js";

type Db = Prisma.TransactionClient;
const id = z.string().uuid();
const page = z.object({ limit: z.string().regex(/^(?:[1-9]\d?|100)$/).default("25").transform(Number), cursor: id.optional(), status: z.enum(["UNREAD", "READ", "DISMISSED"]).optional() }).strict();
export const notificationPage = page;
export const notificationPatch = z.object({ status: z.enum(["READ", "DISMISSED"]) }).strict();
const select = { id: true, channel: true, status: true, type: true, title: true, body: true, resourceType: true, resourceId: true, metadata: true, readAt: true, dismissedAt: true, createdAt: true, updatedAt: true } as const;
const timestamp = (value: Date | null) => value?.toISOString() ?? null;
const result = <T extends { readAt: Date | null; dismissedAt: Date | null; createdAt: Date; updatedAt: Date }>(row: T) => ({ ...row, readAt: timestamp(row.readAt), dismissedAt: timestamp(row.dismissedAt), createdAt: timestamp(row.createdAt), updatedAt: timestamp(row.updatedAt) });
const pageResult = <T extends { id: string }>(rows: T[], limit: number) => ({ items: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1]!.id : null });

export async function notifications(db: Db, access: Access, query: z.infer<typeof notificationPage>) {
  const rows = await db.notification.findMany({ take: query.limit + 1, orderBy: [{ createdAt: "desc" }, { id: "desc" }], where: { organizationId: access.organizationId, recipientMembershipId: access.membershipId, id: query.cursor ? { lt: query.cursor } : undefined, status: query.status }, select });
  return pageResult(rows.map(result), query.limit);
}

export async function notification(db: Db, access: Access, notificationId: string) {
  const row = await db.notification.findFirst({ where: { id: notificationId, organizationId: access.organizationId, recipientMembershipId: access.membershipId }, select });
  if (!row) throw new ApiError(404, "not_found");
  return result(row);
}

export async function updateNotification(db: Db, access: Access, notificationId: string, input: z.infer<typeof notificationPatch>) {
  const current = await notification(db, access, notificationId);
  if (current.status === "DISMISSED") throw new ApiError(409, "notification_dismissed");
  return result(await db.notification.update({ where: { id: notificationId }, data: { status: input.status, readAt: input.status === "READ" ? new Date() : undefined, dismissedAt: input.status === "DISMISSED" ? new Date() : undefined }, select }));
}

export async function createNotification(db: Db, input: { organizationId: string; recipientMembershipId: string; type: string; title: string; body: string; resourceType?: string; resourceId?: string; metadata?: Prisma.InputJsonValue }) {
  return db.notification.create({ data: { organizationId: input.organizationId, recipientMembershipId: input.recipientMembershipId, type: input.type, title: input.title, body: input.body, resourceType: input.resourceType, resourceId: input.resourceId, metadata: input.metadata }, select: { id: true } });
}

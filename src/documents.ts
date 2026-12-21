import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { ApiError } from "./errors.js";
import { getObject, putObject, checksum } from "./object-storage.js";
import type { Access } from "./workforce.js";

type Db = Prisma.TransactionClient;
const id = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = z.string().trim().min(1).max(200).regex(/^[^\u0000-\u001f\u007f]+$/);
const storageKey = z.string().trim().min(1).max(500).regex(/^[A-Za-z0-9/_:.\-]+$/);
const page = z.object({ limit: z.string().regex(/^(?:[1-9]\d?|100)$/).default("25").transform(Number), cursor: id.optional(), employeeId: id.optional(), status: z.enum(["REQUESTED", "UPLOADED", "UNDER_REVIEW", "ACCEPTED", "REJECTED", "EXPIRED"]).optional() }).strict();
const documentType = z.enum(["IDENTITY", "CONTRACT", "TAX", "MEDICAL", "OTHER"]);
const documentStatus = z.enum(["REQUESTED", "UPLOADED", "UNDER_REVIEW", "ACCEPTED", "REJECTED", "EXPIRED"]);
export const documentPage = page;
export const documentInput = z.object({ employeeId: id, type: documentType, name: text.max(160), storageKey, contentType: z.string().trim().min(1).max(120), sizeBytes: z.number().int().min(1).max(50_000_000), checksum: z.string().regex(/^[A-Fa-f0-9]{64}$/), expiresAt: day.optional(), notes: z.string().trim().max(5000).nullable().optional() }).strict();
export const documentPatch = z.object({ name: text.max(160).optional(), status: documentStatus.optional(), expiresAt: day.nullable().optional(), notes: z.string().trim().max(5000).nullable().optional() }).strict().refine(v => Object.keys(v).length > 0, "At least one field is required");
function result<T extends { id: string }>(rows: T[], limit: number) { return { items: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1].id : null }; }
function employeeWhere(access: Access) { return { organizationId: access.organizationId, archivedAt: null, establishmentId: access.establishments ? { in: access.establishments } : undefined }; }
function once(db: Db, access: Access, key: string, body: object, insert: (resourceId: string) => Promise<void>) { const where = { organizationId: access.organizationId, membershipId: access.membershipId, operation: "employee-documents", key }; const requestHash = createHash("sha256").update(JSON.stringify(body)).digest("hex"); const resourceId = randomUUID(); return db.creationReceipt.createMany({ data: [{ ...where, requestHash, resourceId }], skipDuplicates: true }).then(async receipt => { if (!receipt.count) { const previous = await db.creationReceipt.findUniqueOrThrow({ where: { organizationId_membershipId_operation_key: where } }); if (previous.requestHash !== requestHash) throw new ApiError(409, "idempotency_conflict"); return { id: previous.resourceId }; } await insert(resourceId); return { id: resourceId }; }); }
function allowed(from: string, to: string) { const paths: Record<string, string[]> = { REQUESTED: ["UPLOADED", "REJECTED"], UPLOADED: ["UNDER_REVIEW", "REJECTED"], UNDER_REVIEW: ["ACCEPTED", "REJECTED"], ACCEPTED: ["EXPIRED"] }; return paths[from]?.includes(to) ?? false; }
const select = { id: true, employeeId: true, type: true, name: true, storageKey: true, contentType: true, sizeBytes: true, checksum: true, status: true, expiresAt: true, verifiedAt: true, notes: true, createdAt: true, updatedAt: true, deletedAt: true } as const;
export async function documents(db: Db, access: Access, query: z.infer<typeof documentPage>) { const rows = await db.employeeDocument.findMany({ take: query.limit + 1, orderBy: { id: "asc" }, where: { organizationId: access.organizationId, deletedAt: null, id: query.cursor ? { gt: query.cursor } : undefined, employeeId: query.employeeId, employee: employeeWhere(access), status: query.status }, select }); return result(rows, query.limit); }
export async function document(db: Db, access: Access, documentId: string) { const row = await db.employeeDocument.findFirst({ where: { id: documentId, organizationId: access.organizationId, employee: employeeWhere(access) }, select }); if (!row) throw new ApiError(404, "not_found"); return row; }
export function createDocument(db: Db, access: Access, key: string, input: z.infer<typeof documentInput>) { return once(db, access, key, input, async resourceId => { const employee = await db.employee.findFirst({ where: { id: input.employeeId, ...employeeWhere(access) }, select: { id: true } }); if (!employee) throw new ApiError(422, "invalid_reference"); await db.employeeDocument.create({ data: { id: resourceId, organizationId: access.organizationId, employeeId: input.employeeId, type: input.type, name: input.name, storageKey: input.storageKey, contentType: input.contentType, sizeBytes: input.sizeBytes, checksum: input.checksum, expiresAt: input.expiresAt ? new Date(`${input.expiresAt}T00:00:00.000Z`) : undefined, notes: input.notes }, select: { id: true } }); }); }
export async function updateDocument(db: Db, access: Access, documentId: string, input: z.infer<typeof documentPatch>) { const current = await db.employeeDocument.findFirst({ where: { id: documentId, organizationId: access.organizationId, deletedAt: null, employee: employeeWhere(access) }, select: { status: true } }); if (!current) throw new ApiError(404, "not_found"); if (input.status && !allowed(current.status, input.status)) throw new ApiError(409, "invalid_transition"); return db.employeeDocument.update({ where: { id: documentId }, data: { name: input.name, status: input.status, expiresAt: input.expiresAt === undefined ? undefined : input.expiresAt ? new Date(`${input.expiresAt}T00:00:00.000Z`) : null, notes: input.notes, verifiedAt: input.status === "ACCEPTED" ? new Date() : input.status === undefined ? undefined : null }, select }); }
export async function deleteDocument(db: Db, access: Access, documentId: string) { const current = await db.employeeDocument.findFirst({ where: { id: documentId, organizationId: access.organizationId, deletedAt: null, employee: employeeWhere(access) }, select: { id: true } }); if (!current) throw new ApiError(404, "not_found"); return db.employeeDocument.update({ where: { id: documentId }, data: { deletedAt: new Date(), status: "EXPIRED" }, select }); }

export async function uploadDocumentContent(db: Db, access: Access, documentId: string, body: Buffer, contentType: string) {
  const current = await db.employeeDocument.findFirst({ where: { id: documentId, organizationId: access.organizationId, deletedAt: null, employee: employeeWhere(access) }, select: { status: true } });
  if (!current) throw new ApiError(404, "not_found");
  if (!["REQUESTED", "UPLOADED", "REJECTED"].includes(current.status)) throw new ApiError(409, "document_content_immutable");
  if (!body.length) throw new ApiError(422, "document_content_empty");
  if (!/^[A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+$/.test(contentType)) throw new ApiError(400, "invalid_content_type");
  const storageKey = `documents/${access.organizationId}/${documentId}`;
  let stored: { sizeBytes: number; checksum: string };
  try { stored = await putObject(storageKey, body); }
  catch (error) {
    const code = error instanceof Error ? error.message : "object_storage_failed";
    throw new ApiError(code === "object_size_invalid" ? 413 : 503, code);
  }
  try {
    return await db.employeeDocument.update({ where: { id: documentId }, data: { storageKey, contentType: contentType || "application/octet-stream", sizeBytes: stored.sizeBytes, checksum: stored.checksum, status: "UPLOADED", verifiedAt: null }, select });
  } catch (error) {
    throw new ApiError(503, "document_metadata_update_failed");
  }
}

export async function downloadDocumentContent(db: Db, access: Access, documentId: string) {
  const row = await db.employeeDocument.findFirst({ where: { id: documentId, organizationId: access.organizationId, deletedAt: null, employee: employeeWhere(access) }, select: { storageKey: true, contentType: true, checksum: true } });
  if (!row) throw new ApiError(404, "not_found");
  let body: Buffer;
  try { body = await getObject(row.storageKey); }
  catch (error) {
    const code = error instanceof Error ? error.message : "object_storage_failed";
    throw new ApiError(code === "object_storage_not_configured" ? 503 : 404, code === "object_storage_not_configured" ? code : "document_object_not_found");
  }
  if (checksum(body) !== row.checksum) throw new ApiError(503, "document_object_checksum_mismatch");
  return { body, contentType: row.contentType };
}

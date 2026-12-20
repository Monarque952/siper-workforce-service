import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { ApiError } from "./errors.js";
import type { Access } from "./workforce.js";

type Db = Prisma.TransactionClient;
const id = z.string().uuid();
const text = z.string().trim().min(1).max(200).regex(/^[^\u0000-\u001f\u007f]+$/);
const email = z.string().trim().email().max(320);
const page = z.object({ limit: z.string().regex(/^(?:[1-9]\d?|100)$/).default("25").transform(Number), cursor: id.optional() }).strict();
const requisitionStatus = z.enum(["DRAFT", "OPEN", "PAUSED", "FILLED", "CANCELLED"]);
const candidateStatus = z.enum(["ACTIVE", "ARCHIVED"]);
const applicationStatus = z.enum(["APPLIED", "SCREENING", "INTERVIEW", "OFFERED", "HIRED", "REJECTED", "WITHDRAWN"]);

export const recruitingPage = page;
export const requisitionPage = page.extend({ status: requisitionStatus.optional() });
export const candidatePage = page.extend({ status: candidateStatus.optional() });
export const applicationPage = page.extend({ status: applicationStatus.optional(), candidateId: id.optional(), requisitionId: id.optional() });
export const requisitionInput = z.object({ title: text.max(120), description: z.string().trim().max(5000).nullable().optional(), departmentId: id.nullable().optional(), positionId: id.nullable().optional() }).strict();
export const requisitionPatch = requisitionInput.partial().extend({ status: requisitionStatus.optional() }).strict().refine(value => Object.keys(value).length > 0, "At least one field is required");
export const candidateInput = z.object({ firstName: text.max(120), lastName: text.max(120), email, phone: text.max(40).optional(), source: text.max(120).optional() }).strict();
export const candidatePatch = candidateInput.partial().extend({ status: candidateStatus.optional() }).strict().refine(value => Object.keys(value).length > 0, "At least one field is required");
export const applicationInput = z.object({ requisitionId: id, candidateId: id, notes: z.string().trim().max(5000).nullable().optional() }).strict();
export const applicationPatch = z.object({ status: applicationStatus.optional(), notes: z.string().trim().max(5000).nullable().optional() }).strict().refine(value => Object.keys(value).length > 0, "At least one field is required");

function result<T extends { id: string }>(rows: T[], limit: number) { return { items: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1].id : null }; }
function cursor(query: z.infer<typeof page>) { return { take: query.limit + 1, orderBy: { id: "asc" as const }, where: { id: query.cursor ? { gt: query.cursor } : undefined } }; }
async function createOnce(db: Db, access: Access, operation: string, key: string, body: object, insert: (resourceId: string) => Promise<void>) {
  const where = { organizationId: access.organizationId, membershipId: access.membershipId, operation, key };
  const requestHash = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const resourceId = randomUUID();
  const receipt = await db.creationReceipt.createMany({ data: [{ ...where, requestHash, resourceId }], skipDuplicates: true });
  if (receipt.count === 0) {
    const previous = await db.creationReceipt.findUniqueOrThrow({ where: { organizationId_membershipId_operation_key: where } });
    if (previous.requestHash !== requestHash) throw new ApiError(409, "idempotency_conflict");
    return { id: previous.resourceId };
  }
  await insert(resourceId);
  return { id: resourceId };
}
async function references(db: Db, organizationId: string, departmentId?: string | null, positionId?: string | null) {
  if (departmentId) {
    const row = await db.department.findFirst({ where: { id: departmentId, organizationId, active: true }, select: { id: true } });
    if (!row) throw new ApiError(422, "invalid_reference");
  }
  if (positionId) {
    const row = await db.position.findFirst({ where: { id: positionId, organizationId, active: true }, select: { id: true } });
    if (!row) throw new ApiError(422, "invalid_reference");
  }
}
const requisitionSelect = { id: true, title: true, description: true, departmentId: true, positionId: true, status: true, openedAt: true, closedAt: true, createdAt: true, updatedAt: true } as const;
const candidateSelect = { id: true, firstName: true, lastName: true, email: true, phone: true, source: true, status: true, createdAt: true, updatedAt: true, archivedAt: true } as const;
const applicationSelect = { id: true, requisitionId: true, candidateId: true, status: true, notes: true, appliedAt: true, createdAt: true, updatedAt: true, candidate: { select: { firstName: true, lastName: true, email: true } }, requisition: { select: { title: true, status: true } } } as const;

export async function requisitions(db: Db, access: Access, query: z.infer<typeof requisitionPage>) {
  const rows = await db.jobRequisition.findMany({ ...cursor(query), where: { organizationId: access.organizationId, id: query.cursor ? { gt: query.cursor } : undefined, status: query.status }, select: requisitionSelect });
  return result(rows, query.limit);
}
export async function requisition(db: Db, access: Access, requisitionId: string) {
  const row = await db.jobRequisition.findFirst({ where: { id: requisitionId, organizationId: access.organizationId }, select: requisitionSelect });
  if (!row) throw new ApiError(404, "not_found"); return row;
}
export function createRequisition(db: Db, access: Access, key: string, input: z.infer<typeof requisitionInput>) {
  return createOnce(db, access, "requisitions", key, input, async resourceId => { await references(db, access.organizationId, input.departmentId, input.positionId); await db.jobRequisition.create({ data: { id: resourceId, organizationId: access.organizationId, title: input.title, description: input.description, departmentId: input.departmentId, positionId: input.positionId }, select: { id: true } }); });
}
export async function updateRequisition(db: Db, access: Access, requisitionId: string, input: z.infer<typeof requisitionPatch>) {
  const current = await db.jobRequisition.findFirst({ where: { id: requisitionId, organizationId: access.organizationId }, select: requisitionSelect });
  if (!current) throw new ApiError(404, "not_found");
  if (input.status && !allowedRequisitionTransition(current.status, input.status)) throw new ApiError(409, "invalid_transition");
  await references(db, access.organizationId, input.departmentId, input.positionId);
  const now = new Date();
  return db.jobRequisition.update({ where: { id: requisitionId }, data: { title: input.title, description: input.description === undefined ? undefined : input.description, departmentId: input.departmentId === undefined ? undefined : input.departmentId, positionId: input.positionId === undefined ? undefined : input.positionId, status: input.status, openedAt: input.status === "OPEN" && !current.openedAt ? now : undefined, closedAt: input.status && ["FILLED", "CANCELLED"].includes(input.status) ? now : undefined }, select: requisitionSelect });
}
function allowedRequisitionTransition(from: string, to: string) { return (from === "DRAFT" && ["OPEN", "CANCELLED"].includes(to)) || (from === "OPEN" && ["PAUSED", "FILLED", "CANCELLED"].includes(to)) || (from === "PAUSED" && ["OPEN", "CANCELLED"].includes(to)); }
export async function deleteRequisition(db: Db, access: Access, requisitionId: string) { return updateRequisition(db, access, requisitionId, { status: "CANCELLED" }); }

export async function candidates(db: Db, access: Access, query: z.infer<typeof candidatePage>) { const rows = await db.candidate.findMany({ ...cursor(query), where: { organizationId: access.organizationId, id: query.cursor ? { gt: query.cursor } : undefined, status: query.status ?? "ACTIVE" }, select: candidateSelect }); return result(rows, query.limit); }
export async function candidate(db: Db, access: Access, candidateId: string) { const row = await db.candidate.findFirst({ where: { id: candidateId, organizationId: access.organizationId }, select: candidateSelect }); if (!row) throw new ApiError(404, "not_found"); return row; }
export function createCandidate(db: Db, access: Access, key: string, input: z.infer<typeof candidateInput>) { return createOnce(db, access, "candidates", key, input, async resourceId => { await db.candidate.create({ data: { id: resourceId, organizationId: access.organizationId, ...input }, select: { id: true } }); }); }
export async function updateCandidate(db: Db, access: Access, candidateId: string, input: z.infer<typeof candidatePatch>) { const current = await db.candidate.findFirst({ where: { id: candidateId, organizationId: access.organizationId }, select: { status: true } }); if (!current) throw new ApiError(404, "not_found"); if (current.status === "ARCHIVED" && input.status !== "ACTIVE") throw new ApiError(409, "already_deleted"); return db.candidate.update({ where: { id: candidateId }, data: { firstName: input.firstName, lastName: input.lastName, email: input.email, phone: input.phone, source: input.source, status: input.status, archivedAt: input.status === "ARCHIVED" ? new Date() : input.status === "ACTIVE" ? null : undefined }, select: candidateSelect }); }
export async function deleteCandidate(db: Db, access: Access, candidateId: string) { return updateCandidate(db, access, candidateId, { status: "ARCHIVED" }); }

export async function applications(db: Db, access: Access, query: z.infer<typeof applicationPage>) { const rows = await db.application.findMany({ ...cursor(query), where: { organizationId: access.organizationId, id: query.cursor ? { gt: query.cursor } : undefined, status: query.status, candidateId: query.candidateId, requisitionId: query.requisitionId }, select: applicationSelect }); return result(rows, query.limit); }
export async function application(db: Db, access: Access, applicationId: string) { const row = await db.application.findFirst({ where: { id: applicationId, organizationId: access.organizationId }, select: applicationSelect }); if (!row) throw new ApiError(404, "not_found"); return row; }
export function createApplication(db: Db, access: Access, key: string, input: z.infer<typeof applicationInput>) { return createOnce(db, access, "applications", key, input, async resourceId => { const [requisition, candidate] = await Promise.all([db.jobRequisition.findFirst({ where: { id: input.requisitionId, organizationId: access.organizationId, status: { in: ["OPEN", "PAUSED"] } }, select: { id: true } }), db.candidate.findFirst({ where: { id: input.candidateId, organizationId: access.organizationId, status: "ACTIVE" }, select: { id: true } })]); if (!requisition || !candidate) throw new ApiError(422, "invalid_reference"); await db.application.create({ data: { id: resourceId, organizationId: access.organizationId, requisitionId: input.requisitionId, candidateId: input.candidateId, notes: input.notes }, select: { id: true } }); }); }
export async function updateApplication(db: Db, access: Access, applicationId: string, input: z.infer<typeof applicationPatch>) { const current = await db.application.findFirst({ where: { id: applicationId, organizationId: access.organizationId }, select: { status: true } }); if (!current) throw new ApiError(404, "not_found"); if (input.status && !allowedApplicationTransition(current.status, input.status)) throw new ApiError(409, "invalid_transition"); return db.application.update({ where: { id: applicationId }, data: { status: input.status, notes: input.notes }, select: applicationSelect }); }
function allowedApplicationTransition(from: string, to: string) { const paths: Record<string, string[]> = { APPLIED: ["SCREENING", "REJECTED", "WITHDRAWN"], SCREENING: ["INTERVIEW", "REJECTED", "WITHDRAWN"], INTERVIEW: ["OFFERED", "REJECTED", "WITHDRAWN"], OFFERED: ["HIRED", "REJECTED", "WITHDRAWN"] }; return paths[from]?.includes(to) ?? false; }
export async function deleteApplication(db: Db, access: Access, applicationId: string) { return updateApplication(db, access, applicationId, { status: "WITHDRAWN" }); }

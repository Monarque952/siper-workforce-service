import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { Principal } from "./auth.js";
import { ApiError } from "./errors.js";
import { z } from "zod";

type Db = Prisma.TransactionClient;
export const id = z.string().uuid();
const name = z.string().trim().min(1).max(120).regex(/^[^\u0000-\u001f\u007f]+$/);
export const namedRecord = z.object({ name }).strict();
export const newEmployee = z.object({
  employeeNumber: name.max(64),
  firstName: name,
  lastName: name,
  establishmentId: id,
  departmentId: id.optional(),
  positionId: id.optional()
}).strict();
export const page = z.object({
  limit: z.string().regex(/^(?:[1-9]\d?|100)$/).default("25").transform(Number),
  cursor: id.optional()
}).strict();
export const employeePage = page.extend({ establishmentId: id.optional() });
export const idempotencyKey = z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/);
const permission = z.string().trim().min(1).max(100).regex(/^[a-z][a-z0-9:._-]*$/);
const issuer = z.string().url().max(500);
const subject = z.string().trim().min(1).max(500);
const principalKind = z.enum(["HUMAN", "SERVICE"]);
const establishmentIds = z.array(id).max(100);
export const membershipInput = z.object({
  issuer, subject, kind: principalKind, employeeId: id.optional(), active: z.boolean().default(false),
  allEstablishments: z.boolean().default(false), establishmentIds: establishmentIds.default([]),
  permissions: z.array(permission).max(100).default([])
}).strict().superRefine((value, context) => {
  if (!value.allEstablishments && value.establishmentIds.length === 0) {
    context.addIssue({ code: "custom", path: ["establishmentIds"], message: "At least one establishment is required unless allEstablishments is true" });
  }
  if (value.allEstablishments && value.establishmentIds.length > 0) {
    context.addIssue({ code: "custom", path: ["establishmentIds"], message: "Cannot combine allEstablishments with establishmentIds" });
  }
});
export const membershipPatch = z.object({
  employeeId: id.nullable().optional(), active: z.boolean().optional(),
  allEstablishments: z.boolean().optional(), establishmentIds: establishmentIds.optional(),
  permissions: z.array(permission).max(100).optional()
}).strict().superRefine((value, context) => {
  if (value.allEstablishments === true && value.establishmentIds && value.establishmentIds.length > 0) {
    context.addIssue({ code: "custom", path: ["establishmentIds"], message: "Cannot combine allEstablishments with establishmentIds" });
  }
});

export async function authorize(db: Db, principal: Principal, organizationId: string, permission: string) {
  const membership = await db.membership.findFirst({
    where: {
      organizationId, active: true, organization: { active: true },
      identity: { ...principal, active: true },
      permissions: { has: permission }
    },
    select: { id: true, allEstablishments: true, grants: { select: { establishmentId: true } } }
  });
  if (!membership) throw new ApiError(403, "forbidden");
  const establishments = membership.allEstablishments
    ? null : membership.grants.map(grant => grant.establishmentId);
  if (establishments?.length === 0) throw new ApiError(403, "forbidden");
  return { organizationId, membershipId: membership.id, establishments };
}
export type Access = Awaited<ReturnType<typeof authorize>>;

function organizationAdmin(access: Access) {
  if (access.establishments !== null) throw new ApiError(403, "forbidden");
}

function scopedEstablishments(access: Access, requested?: string) {
  if (requested && access.establishments && !access.establishments.includes(requested)) {
    throw new ApiError(403, "forbidden");
  }
  return requested ?? (access.establishments ? { in: access.establishments } : undefined);
}

function paging({ cursor, limit }: z.infer<typeof page>) {
  return {
    where: { id: cursor ? { gt: cursor } : undefined },
    orderBy: { id: "asc" as const },
    take: limit + 1
  };
}

function result<T extends { id: string }>(rows: T[], limit: number) {
  return { items: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1].id : null };
}

const directoryFields = {
  id: true, employeeNumber: true, firstName: true, lastName: true, status: true,
  establishmentId: true, departmentId: true, positionId: true
} as const;

export async function employees(db: Db, access: Access, query: z.infer<typeof employeePage>) {
  const { where, ...options } = paging(query);
  const rows = await db.employee.findMany({
    ...options, select: directoryFields,
    where: { ...where, organizationId: access.organizationId,
      establishmentId: scopedEstablishments(access, query.establishmentId) }
  });
  return result(rows, query.limit);
}

export async function employee(db: Db, access: Access, employeeId: string) {
  const row = await db.employee.findFirst({
    where: { id: employeeId, organizationId: access.organizationId,
      establishmentId: scopedEstablishments(access) },
    select: directoryFields
  });
  if (!row) throw new ApiError(404, "not_found");
  return row;
}

export type Catalog = "establishments" | "departments" | "positions";

export async function catalog(db: Db, access: Access, kind: Catalog, query: z.infer<typeof page>) {
  const { where, ...options } = paging(query);
  const args = {
    ...options, select: { id: true, name: true } as const,
    where: { ...where, organizationId: access.organizationId }
  };
  if (kind === "establishments") {
    const rows = await db.establishment.findMany({
      ...args, where: { ...args.where, AND: { id: scopedEstablishments(access) } }
    });
    return result(rows, query.limit);
  }
  return result(kind === "departments"
    ? await db.department.findMany(args) : await db.position.findMany(args), query.limit);
}

// The receipt and the created row share a transaction. Concurrent retries wait on
// the unique receipt key, then read the committed ID under PostgreSQL READ COMMITTED.
async function createOnce(db: Db, access: Access, operation: string, key: string,
  body: object, insert: (resourceId: string) => Promise<unknown>) {
  const { organizationId, membershipId } = access;
  const where = { organizationId, membershipId, operation, key };
  const requestHash = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const resourceId = randomUUID();
  const receipt = await db.creationReceipt.createMany({
    data: [{ ...where, requestHash, resourceId }], skipDuplicates: true
  });
  if (receipt.count === 0) {
    const previous = await db.creationReceipt.findUniqueOrThrow({
      where: { organizationId_membershipId_operation_key: where }
    });
    if (previous.requestHash !== requestHash) throw new ApiError(409, "idempotency_conflict");
    return { id: previous.resourceId };
  }
  await insert(resourceId);
  return { id: resourceId };
}

export function createEmployee(db: Db, access: Access, key: string, input: z.infer<typeof newEmployee>) {
  scopedEstablishments(access, input.establishmentId);
  return createOnce(db, access, "employees", key, input, resourceId =>
    db.employee.create({
      data: { ...input, id: resourceId, organizationId: access.organizationId },
      select: { id: true }
    }));
}

export function createCatalogEntry(db: Db, access: Access, kind: Catalog, key: string,
  input: z.infer<typeof namedRecord>) {
  if (access.establishments !== null) throw new ApiError(403, "forbidden");
  return createOnce(db, access, kind, key, input, async resourceId => {
    const data = { id: resourceId, organizationId: access.organizationId, name: input.name };
    if (kind === "establishments") return db.establishment.create({ data });
    if (kind === "departments") return db.department.create({ data });
    return db.position.create({ data });
  });
}

const membershipSelect = {
  id: true, active: true, allEstablishments: true, employeeId: true, permissions: true,
  identity: { select: { issuer: true, subject: true, kind: true, active: true } },
  grants: { select: { establishmentId: true } }
} as const;

function membershipResult(row: { id: string; active: boolean; allEstablishments: boolean; employeeId: string | null; permissions: string[]; identity: { issuer: string; subject: string; kind: string; active: boolean }; grants: { establishmentId: string }[] }) {
  return {
    id: row.id, issuer: row.identity.issuer, subject: row.identity.subject, kind: row.identity.kind,
    identityActive: row.identity.active, active: row.active, employeeId: row.employeeId,
    allEstablishments: row.allEstablishments, establishmentIds: row.grants.map(grant => grant.establishmentId),
    permissions: row.permissions
  };
}

export async function memberships(db: Db, access: Access, query: z.infer<typeof page>) {
  organizationAdmin(access);
  const { where, ...options } = paging(query);
  const rows = await db.membership.findMany({
    ...options, where: { ...where, organizationId: access.organizationId }, select: membershipSelect
  });
  return result(rows.map(membershipResult), query.limit);
}

async function validateMembershipTarget(db: Db, organizationId: string, employeeId: string | null | undefined,
  allEstablishments: boolean, establishmentIds: string[]) {
  if (employeeId) {
    const employee = await db.employee.findFirst({ where: { id: employeeId, organizationId }, select: { id: true } });
    if (!employee) throw new ApiError(422, "invalid_reference");
  }
  if (allEstablishments) return;
  const count = await db.establishment.count({ where: { organizationId, id: { in: establishmentIds } } });
  if (count !== establishmentIds.length) throw new ApiError(422, "invalid_reference");
}

async function saveEstablishmentGrants(db: Db, organizationId: string, membershipId: string,
  allEstablishments: boolean, establishmentIds: string[]) {
  await db.establishmentGrant.deleteMany({ where: { organizationId, membershipId } });
  if (!allEstablishments && establishmentIds.length > 0) {
    await db.establishmentGrant.createMany({
      data: establishmentIds.map(establishmentId => ({ organizationId, membershipId, establishmentId }))
    });
  }
}

export function createMembership(db: Db, access: Access, key: string, input: z.infer<typeof membershipInput>) {
  organizationAdmin(access);
  return createOnce(db, access, "memberships", key, input, async resourceId => {
    await validateMembershipTarget(db, access.organizationId, input.employeeId, input.allEstablishments, input.establishmentIds);
    const identity = await db.externalIdentity.upsert({
      where: { issuer_subject: { issuer: input.issuer, subject: input.subject } },
      update: {}, create: { issuer: input.issuer, subject: input.subject, kind: input.kind }
    });
    if (identity.kind !== input.kind) throw new ApiError(409, "identity_kind_conflict");
    await db.membership.create({
      data: { id: resourceId, organizationId: access.organizationId, identityId: identity.id,
        employeeId: input.employeeId, active: input.active, allEstablishments: input.allEstablishments,
        permissions: input.permissions }
    });
    await saveEstablishmentGrants(db, access.organizationId, resourceId, input.allEstablishments, input.establishmentIds);
  });
}

export async function updateMembership(db: Db, access: Access, membershipId: string,
  input: z.infer<typeof membershipPatch>) {
  organizationAdmin(access);
  const current = await db.membership.findFirst({
    where: { id: membershipId, organizationId: access.organizationId },
    select: { active: true, allEstablishments: true, employeeId: true, permissions: true, grants: { select: { establishmentId: true } } }
  });
  if (!current) throw new ApiError(404, "not_found");
  const nextEmployeeId = input.employeeId === undefined ? current.employeeId : input.employeeId;
  const nextAll = input.allEstablishments ?? current.allEstablishments;
  const nextEstablishments = input.establishmentIds ?? current.grants.map(grant => grant.establishmentId);
  await validateMembershipTarget(db, access.organizationId, nextEmployeeId, nextAll, nextEstablishments);
  await db.membership.update({
    where: { organizationId_id: { organizationId: access.organizationId, id: membershipId } },
    data: { employeeId: nextEmployeeId, active: input.active ?? current.active,
      allEstablishments: nextAll, permissions: input.permissions ?? current.permissions }
  });
  if (input.allEstablishments !== undefined || input.establishmentIds !== undefined) {
    await saveEstablishmentGrants(db, access.organizationId, membershipId, nextAll, nextEstablishments);
  }
  const row = await db.membership.findUniqueOrThrow({
    where: { organizationId_id: { organizationId: access.organizationId, id: membershipId } }, select: membershipSelect
  });
  return membershipResult(row);
}

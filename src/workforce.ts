import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { Principal } from "./auth.js";
import { ApiError } from "./errors.js";
import { z } from "zod";

type Db = Prisma.TransactionClient;
export const id = z.string().uuid();
const name = z.string().trim().min(1).max(120).regex(/^[^\u0000-\u001f\u007f]+$/);
export const namedRecord = z.object({ name }).strict();
export const namedRecordPatch = z.object({ name: name.optional(), active: z.boolean().optional() }).strict()
  .refine(value => Object.keys(value).length > 0, "At least one field is required");
export const organizationPatch = z.object({ name: name.optional(), active: z.boolean().optional() }).strict()
  .refine(value => Object.keys(value).length > 0, "At least one field is required");
const employeeStatus = z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]);
const email = z.string().trim().email().max(320);
const phone = z.string().trim().min(1).max(40).regex(/^[+0-9()./ -]+$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}, "Invalid calendar date");
export const newEmployee = z.object({
  employeeNumber: name.max(64),
  firstName: name,
  lastName: name,
  establishmentId: id,
  departmentId: id.optional(),
  positionId: id.optional(),
  email: email.optional(),
  phone: phone.optional(),
  birthDate: day.optional()
}).strict();
export const employeePatch = z.object({
  employeeNumber: name.max(64).optional(), firstName: name.optional(), lastName: name.optional(),
  establishmentId: id.nullable().optional(), departmentId: id.nullable().optional(), positionId: id.nullable().optional(),
  email: email.nullable().optional(), phone: phone.nullable().optional(), birthDate: day.nullable().optional(),
  status: employeeStatus.optional()
}).strict().refine(value => Object.keys(value).length > 0, "At least one field is required");
export const page = z.object({
  limit: z.string().regex(/^(?:[1-9]\d?|100)$/).default("25").transform(Number),
  cursor: id.optional()
}).strict();
export const employeePage = page.extend({ establishmentId: id.optional() });
export const idempotencyKey = z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/);
const permission = z.string().trim().min(1).max(100).regex(/^[a-z][a-z0-9:._-]*$/);
const accountEmail = z.string().trim().email().max(320);
const principalKind = z.enum(["HUMAN", "SERVICE"]);
const establishmentIds = z.array(id).max(100);
export const membershipInput = z.object({
  email: accountEmail, kind: principalKind, employeeId: id.optional(), active: z.boolean().default(false),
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
}).strict().refine(value => Object.keys(value).length > 0, "At least one field is required").superRefine((value, context) => {
  if (value.allEstablishments === true && value.establishmentIds && value.establishmentIds.length > 0) {
    context.addIssue({ code: "custom", path: ["establishmentIds"], message: "Cannot combine allEstablishments with establishmentIds" });
  }
});
const contractType = z.enum(["PERMANENT", "FIXED_TERM", "INTERNSHIP", "OTHER"]);
const contractStatus = z.enum(["ACTIVE", "EXPIRED", "TERMINATED"]);
export const contractInput = z.object({
  employeeId: id, type: contractType, startDate: day, endDate: day.optional()
}).strict().superRefine((value, context) => {
  if (value.endDate && value.endDate < value.startDate) {
    context.addIssue({ code: "custom", path: ["endDate"], message: "End date must be on or after start date" });
  }
});
export const contractPatch = z.object({
  endDate: day.nullable().optional(), status: contractStatus.optional()
}).strict().refine(value => Object.keys(value).length > 0, "At least one field is required");
export const contractPage = page.extend({ employeeId: id.optional(), status: contractStatus.optional() });
const attendanceStatus = z.enum(["PRESENT", "ABSENT", "LATE", "EXCUSED"]);
const timestamp = z.string().refine(value => !Number.isNaN(Date.parse(value)), "Invalid timestamp");
export const attendanceInput = z.object({
  employeeId: id, date: day, checkIn: timestamp.optional(), checkOut: timestamp.optional(),
  status: attendanceStatus, note: z.string().trim().max(500).optional()
}).strict().superRefine((value, context) => {
  if (value.checkIn && value.checkOut && Date.parse(value.checkOut) < Date.parse(value.checkIn)) {
    context.addIssue({ code: "custom", path: ["checkOut"], message: "Check-out must be on or after check-in" });
  }
});
export const attendancePatch = z.object({
  checkIn: timestamp.nullable().optional(), checkOut: timestamp.nullable().optional(),
  status: attendanceStatus.optional(), note: z.string().trim().max(500).nullable().optional()
}).strict().refine(value => Object.keys(value).length > 0, "At least one field is required");
export const attendancePage = page.extend({
  employeeId: id.optional(), dateFrom: day.optional(), dateTo: day.optional(), status: attendanceStatus.optional()
}).superRefine((value, context) => {
  if (value.dateFrom && value.dateTo && value.dateTo < value.dateFrom) {
    context.addIssue({ code: "custom", path: ["dateTo"], message: "dateTo must be on or after dateFrom" });
  }
});
const leaveType = z.enum(["ANNUAL", "SICK", "FAMILY", "MATERNITY", "OTHER"]);
const leaveStatus = z.enum(["PENDING", "APPROVED", "REJECTED", "CANCELLED"]);
export const leaveInput = z.object({
  employeeId: id, type: leaveType, startDate: day, endDate: day, holidayCalendarId: id.optional(), supportingDocumentId: id.optional(), reason: z.string().trim().max(1000).optional()
}).strict().superRefine((value, context) => {
  if (value.endDate < value.startDate) {
    context.addIssue({ code: "custom", path: ["endDate"], message: "End date must be on or after start date" });
  }
});
export const leavePatch = z.object({ status: leaveStatus, supportingDocumentId: id.nullable().optional(), reason: z.string().trim().max(1000).nullable().optional() }).strict();
export const leavePage = page.extend({
  employeeId: id.optional(), dateFrom: day.optional(), dateTo: day.optional(), status: leaveStatus.optional()
}).superRefine((value, context) => {
  if (value.dateFrom && value.dateTo && value.dateTo < value.dateFrom) {
    context.addIssue({ code: "custom", path: ["dateTo"], message: "dateTo must be on or after dateFrom" });
  }
});
const dependentRelation = z.enum(["SPOUSE", "CHILD", "OTHER"]);
export const dependentInput = z.object({
  employeeId: id, firstName: name, lastName: name, relation: dependentRelation,
  birthDate: day.optional(), isEligible: z.boolean().default(true)
}).strict();
export const dependentPatch = z.object({
  firstName: name.optional(), lastName: name.optional(), relation: dependentRelation.optional(),
  birthDate: day.nullable().optional(), isEligible: z.boolean().optional()
}).strict().refine(value => Object.keys(value).length > 0, "At least one field is required");
export const dependentPage = page.extend({ employeeId: id.optional() });

export async function authorize(db: Db, principal: Principal, organizationId: string, permission: string) {
  const membership = await db.membership.findFirst({
    where: {
      organizationId, active: true, organization: { active: true },
      identity: { ...principal, active: true },
      permissions: { has: permission }
    },
    select: { id: true, allEstablishments: true, grants: { where: { establishment: { active: true } }, select: { establishmentId: true } } }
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
const employeeDetailFields = {
  ...directoryFields, email: true, phone: true, birthDate: true, createdAt: true, updatedAt: true, archivedAt: true
} as const;

export async function employees(db: Db, access: Access, query: z.infer<typeof employeePage>) {
  const { where, ...options } = paging(query);
  const rows = await db.employee.findMany({
    ...options, select: directoryFields,
    where: { ...where, organizationId: access.organizationId,
      establishmentId: scopedEstablishments(access, query.establishmentId), archivedAt: null }
  });
  return result(rows, query.limit);
}

export async function employee(db: Db, access: Access, employeeId: string) {
  const row = await db.employee.findFirst({
    where: { id: employeeId, organizationId: access.organizationId,
      establishmentId: scopedEstablishments(access) },
    select: employeeDetailFields
  });
  if (!row) throw new ApiError(404, "not_found");
  return row;
}

async function validateEmployeeReferences(db: Db, organizationId: string,
  departmentId: string | null | undefined, positionId: string | null | undefined) {
  if (departmentId !== undefined) {
    const department = departmentId === null ? null : await db.department.findFirst({ where: { id: departmentId, organizationId, active: true }, select: { id: true } });
    if (departmentId !== null && !department) throw new ApiError(422, "invalid_reference");
  }
  if (positionId !== undefined) {
    const position = positionId === null ? null : await db.position.findFirst({ where: { id: positionId, organizationId, active: true }, select: { id: true } });
    if (positionId !== null && !position) throw new ApiError(422, "invalid_reference");
  }
}

export async function updateEmployee(db: Db, access: Access, employeeId: string,
  input: z.infer<typeof employeePatch>) {
  const current = await db.employee.findFirst({
    where: { id: employeeId, organizationId: access.organizationId, establishmentId: scopedEstablishments(access) },
    select: employeeDetailFields
  });
  if (!current) throw new ApiError(404, "not_found");
  const nextEstablishment = input.establishmentId === undefined ? current.establishmentId : input.establishmentId;
  if (nextEstablishment === null) organizationAdmin(access);
  else scopedEstablishments(access, nextEstablishment);
  await validateEmployeeReferences(db, access.organizationId, input.departmentId, input.positionId);
  const row = await db.employee.update({
    where: { id: employeeId },
    data: {
      employeeNumber: input.employeeNumber, firstName: input.firstName, lastName: input.lastName,
      establishmentId: input.establishmentId === undefined ? undefined : input.establishmentId,
      departmentId: input.departmentId === undefined ? undefined : input.departmentId,
      positionId: input.positionId === undefined ? undefined : input.positionId,
      email: input.email === undefined ? undefined : input.email,
      phone: input.phone === undefined ? undefined : input.phone,
      birthDate: input.birthDate === undefined ? undefined : input.birthDate ? new Date(`${input.birthDate}T00:00:00.000Z`) : null,
      status: input.status,
      archivedAt: input.status === "ACTIVE" ? null : undefined
    },
    select: employeeDetailFields
  });
  return row;
}

export type Catalog = "establishments" | "departments" | "positions";

export async function catalog(db: Db, access: Access, kind: Catalog, query: z.infer<typeof page>) {
  const { where, ...options } = paging(query);
  const args = {
    ...options, select: { id: true, name: true, active: true } as const,
    where: { ...where, organizationId: access.organizationId, active: true }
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

export async function updateCatalogEntry(db: Db, access: Access, kind: Catalog, entryId: string,
  input: z.infer<typeof namedRecordPatch>) {
  organizationAdmin(access);
  const where = { id: entryId, organizationId: access.organizationId };
  const current = kind === "establishments"
    ? await db.establishment.findFirst({ where, select: { id: true, active: true } })
    : kind === "departments"
      ? await db.department.findFirst({ where, select: { id: true, active: true } })
      : await db.position.findFirst({ where, select: { id: true, active: true } });
  if (!current) throw new ApiError(404, "not_found");
  if (input.name === undefined && input.active === undefined) throw new ApiError(400, "invalid_request");
  const row = kind === "establishments"
    ? await db.establishment.update({ where: { id: entryId }, data: { name: input.name, active: input.active }, select: { id: true, name: true, active: true } })
    : kind === "departments"
      ? await db.department.update({ where: { id: entryId }, data: { name: input.name, active: input.active }, select: { id: true, name: true, active: true } })
      : await db.position.update({ where: { id: entryId }, data: { name: input.name, active: input.active }, select: { id: true, name: true, active: true } });
  return row;
}

export async function catalogEntry(db: Db, access: Access, kind: Catalog, entryId: string) {
  const where = kind === "establishments"
    ? { id: entryId, organizationId: access.organizationId, AND: { id: scopedEstablishments(access) } }
    : { id: entryId, organizationId: access.organizationId };
  const row = kind === "establishments"
    ? await db.establishment.findFirst({ where, select: { id: true, name: true, active: true } })
    : kind === "departments"
      ? await db.department.findFirst({ where, select: { id: true, name: true, active: true } })
      : await db.position.findFirst({ where, select: { id: true, name: true, active: true } });
  if (!row) throw new ApiError(404, "not_found");
  return row;
}

export async function organization(db: Db, access: Access) {
  return db.organization.findUniqueOrThrow({ where: { id: access.organizationId }, select: { id: true, name: true, active: true } });
}

export async function updateOrganization(db: Db, access: Access, input: z.infer<typeof organizationPatch>) {
  organizationAdmin(access);
  return db.organization.update({ where: { id: access.organizationId }, data: { name: input.name, active: input.active }, select: { id: true, name: true, active: true } });
}

export async function deleteOrganization(db: Db, access: Access) {
  organizationAdmin(access);
  const current = await db.organization.findUnique({ where: { id: access.organizationId }, select: { active: true } });
  if (!current) throw new ApiError(404, "not_found");
  if (!current.active) throw new ApiError(409, "already_deleted");
  return db.organization.update({ where: { id: access.organizationId }, data: { active: false }, select: { id: true, name: true, active: true } });
}

export async function deleteCatalogEntry(db: Db, access: Access, kind: Catalog, entryId: string) {
  organizationAdmin(access);
  const current = await catalogEntry(db, access, kind, entryId);
  if (!current.active) throw new ApiError(409, "already_deleted");
  return kind === "establishments"
    ? db.establishment.update({ where: { id: entryId }, data: { active: false }, select: { id: true, name: true, active: true } })
    : kind === "departments"
      ? db.department.update({ where: { id: entryId }, data: { active: false }, select: { id: true, name: true, active: true } })
      : db.position.update({ where: { id: entryId }, data: { active: false }, select: { id: true, name: true, active: true } });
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
  return createOnce(db, access, "employees", key, input, async resourceId => {
    const establishment = await db.establishment.findFirst({ where: { id: input.establishmentId, organizationId: access.organizationId, active: true }, select: { id: true } });
    if (!establishment) throw new ApiError(422, "invalid_reference");
    await validateEmployeeReferences(db, access.organizationId, input.departmentId, input.positionId);
    return db.employee.create({
      data: {
        id: resourceId, organizationId: access.organizationId, employeeNumber: input.employeeNumber,
        firstName: input.firstName, lastName: input.lastName, establishmentId: input.establishmentId,
        departmentId: input.departmentId, positionId: input.positionId, email: input.email, phone: input.phone,
        birthDate: input.birthDate ? new Date(`${input.birthDate}T00:00:00.000Z`) : undefined
      },
      select: { id: true }
    });
  });
}

export async function deleteEmployee(db: Db, access: Access, employeeId: string) {
  const current = await db.employee.findFirst({ where: { id: employeeId, organizationId: access.organizationId, establishmentId: scopedEstablishments(access) }, select: { id: true, archivedAt: true } });
  if (!current) throw new ApiError(404, "not_found");
  if (current.archivedAt) throw new ApiError(409, "already_deleted");
  return db.employee.update({ where: { id: employeeId }, data: { status: "INACTIVE", archivedAt: new Date() }, select: employeeDetailFields });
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
  identity: { select: { issuer: true, subject: true, kind: true, active: true, account: { select: { email: true } } } },
  grants: { select: { establishmentId: true } }
} as const;

function membershipResult(row: { id: string; active: boolean; allEstablishments: boolean; employeeId: string | null; permissions: string[]; identity: { issuer: string; subject: string; kind: string; active: boolean; account: { email: string } | null }; grants: { establishmentId: string }[] }) {
  return {
    id: row.id, email: row.identity.account?.email ?? null, issuer: row.identity.issuer, subject: row.identity.subject, kind: row.identity.kind,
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

export async function membership(db: Db, access: Access, membershipId: string) {
  organizationAdmin(access);
  const row = await db.membership.findFirst({ where: { id: membershipId, organizationId: access.organizationId }, select: membershipSelect });
  if (!row) throw new ApiError(404, "not_found");
  return membershipResult(row);
}

async function validateMembershipTarget(db: Db, organizationId: string, employeeId: string | null | undefined,
  allEstablishments: boolean, establishmentIds: string[]) {
  if (employeeId) {
    const employee = await db.employee.findFirst({ where: { id: employeeId, organizationId }, select: { id: true } });
    if (!employee) throw new ApiError(422, "invalid_reference");
  }
  if (allEstablishments) return;
  const count = await db.establishment.count({ where: { organizationId, id: { in: establishmentIds }, active: true } });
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
    const account = await db.localAccount.findUnique({ where: { email: input.email.toLowerCase() }, include: { identity: true } });
    if (!account?.identity || !account.active || !account.identity.active) throw new ApiError(422, "account_not_found");
    const identity = account.identity;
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

export async function deleteMembership(db: Db, access: Access, membershipId: string) {
  organizationAdmin(access);
  const current = await db.membership.findFirst({ where: { id: membershipId, organizationId: access.organizationId }, select: { active: true } });
  if (!current) throw new ApiError(404, "not_found");
  if (!current.active) throw new ApiError(409, "already_deleted");
  const row = await db.membership.update({ where: { organizationId_id: { organizationId: access.organizationId, id: membershipId } }, data: { active: false }, select: membershipSelect });
  return membershipResult(row);
}

const contractSelect = {
  id: true, employeeId: true, type: true, startDate: true, endDate: true, status: true,
  employee: { select: { employeeNumber: true, firstName: true, lastName: true, establishmentId: true } }
} as const;

function contractResult(row: { id: string; employeeId: string; type: string; startDate: Date; endDate: Date | null; status: string; employee: { employeeNumber: string; firstName: string; lastName: string; establishmentId: string | null } }) {
  return {
    id: row.id, employeeId: row.employeeId, employeeNumber: row.employee.employeeNumber,
    firstName: row.employee.firstName, lastName: row.employee.lastName, establishmentId: row.employee.establishmentId,
    type: row.type, startDate: row.startDate.toISOString().slice(0, 10),
    endDate: row.endDate?.toISOString().slice(0, 10) ?? null, status: row.status
  };
}

function employeeScope(access: Access) {
  return { organizationId: access.organizationId, establishmentId: scopedEstablishments(access) };
}

export async function contracts(db: Db, access: Access, query: z.infer<typeof contractPage>) {
  const { where, ...options } = paging(query);
  const rows = await db.contract.findMany({
    ...options, select: contractSelect,
    where: { ...where, organizationId: access.organizationId, employeeId: query.employeeId,
      status: query.status, employee: employeeScope(access) }
  });
  return result(rows.map(contractResult), query.limit);
}

export async function contract(db: Db, access: Access, contractId: string) {
  const row = await db.contract.findFirst({ where: { id: contractId, organizationId: access.organizationId, employee: employeeScope(access) }, select: contractSelect });
  if (!row) throw new ApiError(404, "not_found");
  return contractResult(row);
}

export function createContract(db: Db, access: Access, key: string, input: z.infer<typeof contractInput>) {
  return createOnce(db, access, "contracts", key, input, async resourceId => {
    const target = await db.employee.findFirst({ where: { id: input.employeeId, ...employeeScope(access) }, select: { id: true } });
    if (!target) throw new ApiError(422, "invalid_reference");
    await ensureContractDoesNotOverlap(db, access.organizationId, input.employeeId,
      new Date(`${input.startDate}T00:00:00.000Z`), input.endDate ? new Date(`${input.endDate}T00:00:00.000Z`) : null);
    await db.contract.create({
      data: { id: resourceId, organizationId: access.organizationId, employeeId: input.employeeId,
        type: input.type, startDate: new Date(`${input.startDate}T00:00:00.000Z`),
        endDate: input.endDate ? new Date(`${input.endDate}T00:00:00.000Z`) : undefined }, select: { id: true }
    });
  });
}

async function ensureContractDoesNotOverlap(db: Db, organizationId: string, employeeId: string,
  startDate: Date, endDate: Date | null, exceptId?: string) {
  const overlap = await db.contract.findFirst({
    where: { organizationId, employeeId, id: exceptId ? { not: exceptId } : undefined,
      status: { in: ["ACTIVE", "EXPIRED"] }, startDate: { lte: endDate ?? new Date("9999-12-31T00:00:00.000Z") },
      OR: [{ endDate: null }, { endDate: { gte: startDate } }] }, select: { id: true }
  });
  if (overlap) throw new ApiError(409, "contract_overlap");
}

export async function updateContract(db: Db, access: Access, contractId: string,
  input: z.infer<typeof contractPatch>) {
  const current = await db.contract.findFirst({ where: { id: contractId, organizationId: access.organizationId, employee: employeeScope(access) }, select: { startDate: true, employeeId: true, endDate: true, status: true } });
  if (!current) throw new ApiError(404, "not_found");
  if (input.endDate && input.endDate < current.startDate.toISOString().slice(0, 10)) {
    throw new ApiError(400, "invalid_request");
  }
  const nextStatus = input.status ?? current.status;
  const nextEndDate = input.endDate === undefined ? current.endDate : input.endDate ? new Date(`${input.endDate}T00:00:00.000Z`) : null;
  if (nextStatus !== "TERMINATED") {
    await ensureContractDoesNotOverlap(db, access.organizationId, current.employeeId, current.startDate, nextEndDate, contractId);
  }
  const row = await db.contract.update({
    where: { id: contractId },
    data: { status: input.status, endDate: input.endDate === undefined ? undefined : input.endDate ? new Date(`${input.endDate}T00:00:00.000Z`) : null },
    select: contractSelect
  });
  return contractResult(row);
}

export async function deleteContract(db: Db, access: Access, contractId: string) {
  const current = await db.contract.findFirst({ where: { id: contractId, organizationId: access.organizationId, employee: employeeScope(access) }, select: { id: true, endDate: true, status: true } });
  if (!current) throw new ApiError(404, "not_found");
  if (current.status === "TERMINATED") throw new ApiError(409, "already_deleted");
  const row = await db.contract.update({ where: { id: contractId }, data: { status: "TERMINATED", endDate: current.endDate ?? new Date() }, select: contractSelect });
  return contractResult(row);
}

const attendanceSelect = {
  id: true, employeeId: true, date: true, checkIn: true, checkOut: true, status: true, note: true, deletedAt: true,
  employee: { select: { employeeNumber: true, firstName: true, lastName: true, establishmentId: true } }
} as const;

function attendanceResult(row: { id: string; employeeId: string; date: Date; checkIn: Date | null; checkOut: Date | null; status: string; note: string | null; deletedAt: Date | null; employee: { employeeNumber: string; firstName: string; lastName: string; establishmentId: string | null } }) {
  return {
    id: row.id, employeeId: row.employeeId, employeeNumber: row.employee.employeeNumber,
    firstName: row.employee.firstName, lastName: row.employee.lastName, establishmentId: row.employee.establishmentId,
    date: row.date.toISOString().slice(0, 10), checkIn: row.checkIn?.toISOString() ?? null,
    checkOut: row.checkOut?.toISOString() ?? null, status: row.status, note: row.note, deletedAt: row.deletedAt?.toISOString() ?? null
  };
}

export async function attendances(db: Db, access: Access, query: z.infer<typeof attendancePage>) {
  const { where, ...options } = paging(query);
  const rows = await db.attendance.findMany({
    ...options, select: attendanceSelect,
    where: { ...where, organizationId: access.organizationId, employeeId: query.employeeId, status: query.status,
      deletedAt: null, date: { gte: query.dateFrom ? new Date(`${query.dateFrom}T00:00:00.000Z`) : undefined,
        lte: query.dateTo ? new Date(`${query.dateTo}T00:00:00.000Z`) : undefined }, employee: employeeScope(access) }
  });
  return result(rows.map(attendanceResult), query.limit);
}

export async function attendance(db: Db, access: Access, attendanceId: string) {
  const row = await db.attendance.findFirst({ where: { id: attendanceId, organizationId: access.organizationId, employee: employeeScope(access) }, select: attendanceSelect });
  if (!row) throw new ApiError(404, "not_found");
  return attendanceResult(row);
}

export function createAttendance(db: Db, access: Access, key: string, input: z.infer<typeof attendanceInput>) {
  return createOnce(db, access, "attendance", key, input, async resourceId => {
    const target = await db.employee.findFirst({ where: { id: input.employeeId, ...employeeScope(access) }, select: { id: true } });
    if (!target) throw new ApiError(422, "invalid_reference");
    await db.attendance.create({
      data: { id: resourceId, organizationId: access.organizationId, employeeId: input.employeeId,
        date: new Date(`${input.date}T00:00:00.000Z`), checkIn: input.checkIn ? new Date(input.checkIn) : undefined,
        checkOut: input.checkOut ? new Date(input.checkOut) : undefined, status: input.status, note: input.note }, select: { id: true }
    });
  });
}

export async function updateAttendance(db: Db, access: Access, attendanceId: string,
  input: z.infer<typeof attendancePatch>) {
  const current = await db.attendance.findFirst({ where: { id: attendanceId, organizationId: access.organizationId, employee: employeeScope(access) }, select: { checkIn: true, deletedAt: true } });
  if (!current) throw new ApiError(404, "not_found");
  if (current.deletedAt) throw new ApiError(409, "already_deleted");
  const nextCheckIn = input.checkIn === undefined ? current.checkIn : input.checkIn ? new Date(input.checkIn) : null;
  const nextCheckOut = input.checkOut === undefined ? undefined : input.checkOut ? new Date(input.checkOut) : null;
  if (nextCheckIn && nextCheckOut && nextCheckOut < nextCheckIn) throw new ApiError(400, "invalid_request");
  const row = await db.attendance.update({
    where: { id: attendanceId },
    data: { checkIn: input.checkIn === undefined ? undefined : nextCheckIn,
      checkOut: input.checkOut === undefined ? undefined : nextCheckOut, status: input.status,
      note: input.note === undefined ? undefined : input.note }, select: attendanceSelect
  });
  return attendanceResult(row);
}

export async function deleteAttendance(db: Db, access: Access, attendanceId: string) {
  const current = await db.attendance.findFirst({ where: { id: attendanceId, organizationId: access.organizationId, employee: employeeScope(access) }, select: { deletedAt: true } });
  if (!current) throw new ApiError(404, "not_found");
  if (current.deletedAt) throw new ApiError(409, "already_deleted");
  const row = await db.attendance.update({ where: { id: attendanceId }, data: { deletedAt: new Date() }, select: attendanceSelect });
  return attendanceResult(row);
}

const leaveSelect = {
  id: true, employeeId: true, type: true, startDate: true, endDate: true, holidayCalendarId: true, supportingDocumentId: true, reason: true, status: true,
  employee: { select: { employeeNumber: true, firstName: true, lastName: true, establishmentId: true } }
} as const;

function leaveResult(row: { id: string; employeeId: string; type: string; startDate: Date; endDate: Date; holidayCalendarId: string | null; supportingDocumentId: string | null; reason: string | null; status: string; employee: { employeeNumber: string; firstName: string; lastName: string; establishmentId: string | null } }) {
  return {
    id: row.id, employeeId: row.employeeId, employeeNumber: row.employee.employeeNumber,
    firstName: row.employee.firstName, lastName: row.employee.lastName, establishmentId: row.employee.establishmentId,
    type: row.type, startDate: row.startDate.toISOString().slice(0, 10), endDate: row.endDate.toISOString().slice(0, 10),
    holidayCalendarId: row.holidayCalendarId, supportingDocumentId: row.supportingDocumentId, reason: row.reason, status: row.status
  };
}

export async function leaveRequests(db: Db, access: Access, query: z.infer<typeof leavePage>) {
  const { where, ...options } = paging(query);
  const rows = await db.leaveRequest.findMany({
    ...options, select: leaveSelect,
    where: { ...where, organizationId: access.organizationId, employeeId: query.employeeId, status: query.status,
      startDate: { lte: query.dateTo ? new Date(`${query.dateTo}T00:00:00.000Z`) : undefined },
      endDate: { gte: query.dateFrom ? new Date(`${query.dateFrom}T00:00:00.000Z`) : undefined },
      employee: employeeScope(access) }
  });
  return result(rows.map(leaveResult), query.limit);
}

export async function leaveRequest(db: Db, access: Access, leaveId: string) {
  const row = await db.leaveRequest.findFirst({ where: { id: leaveId, organizationId: access.organizationId, employee: employeeScope(access) }, select: leaveSelect });
  if (!row) throw new ApiError(404, "not_found");
  return leaveResult(row);
}

export function createLeaveRequest(db: Db, access: Access, key: string, input: z.infer<typeof leaveInput>) {
  return createOnce(db, access, "leave-requests", key, input, async resourceId => {
    const target = await db.employee.findFirst({ where: { id: input.employeeId, ...employeeScope(access) }, select: { id: true } });
    if (!target) throw new ApiError(422, "invalid_reference");
    await ensureLeaveDoesNotOverlap(db, access.organizationId, input.employeeId,
      new Date(`${input.startDate}T00:00:00.000Z`), new Date(`${input.endDate}T00:00:00.000Z`));
    if (input.holidayCalendarId && !await db.holidayCalendar.findFirst({ where: { id: input.holidayCalendarId, organizationId: access.organizationId, active: true }, select: { id: true } })) throw new ApiError(422, "invalid_reference");
    if (input.supportingDocumentId && !await db.employeeDocument.findFirst({ where: { id: input.supportingDocumentId, organizationId: access.organizationId, employeeId: input.employeeId, deletedAt: null, status: { notIn: ["REJECTED", "EXPIRED"] } }, select: { id: true } })) throw new ApiError(422, "invalid_reference");
    await db.leaveRequest.create({
      data: { id: resourceId, organizationId: access.organizationId, employeeId: input.employeeId,
        type: input.type, startDate: new Date(`${input.startDate}T00:00:00.000Z`),
        endDate: new Date(`${input.endDate}T00:00:00.000Z`), holidayCalendarId: input.holidayCalendarId, supportingDocumentId: input.supportingDocumentId, reason: input.reason }, select: { id: true }
    });
  });
}

async function ensureLeaveDoesNotOverlap(db: Db, organizationId: string, employeeId: string,
  startDate: Date, endDate: Date, exceptId?: string) {
  const overlap = await db.leaveRequest.findFirst({
    where: { organizationId, employeeId, id: exceptId ? { not: exceptId } : undefined,
      status: { in: ["PENDING", "APPROVED"] }, startDate: { lte: endDate }, endDate: { gte: startDate } },
    select: { id: true }
  });
  if (overlap) throw new ApiError(409, "leave_overlap");
}

async function countLeaveDays(db: Db, calendarId: string | null, startDate: Date, endDate: Date) {
  const total = Math.floor((endDate.getTime() - startDate.getTime()) / 86_400_000) + 1;
  if (!calendarId) return total;
  const holidays = await db.holiday.findMany({
    where: { calendarId, OR: [{ recurring: false, date: { gte: startDate, lte: endDate } }, { recurring: true }] },
    select: { date: true, recurring: true }
  });
  const exact = new Set(holidays.filter(holiday => !holiday.recurring).map(holiday => holiday.date.toISOString().slice(0, 10)));
  const recurring = new Set(holidays.filter(holiday => holiday.recurring).map(holiday => holiday.date.toISOString().slice(5, 10)));
  let excluded = 0;
  for (let cursor = new Date(startDate); cursor <= endDate; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const iso = cursor.toISOString().slice(0, 10);
    if (exact.has(iso) || recurring.has(iso.slice(5, 10))) excluded += 1;
  }
  return Math.max(0, total - excluded);
}

export async function updateLeaveRequest(db: Db, access: Access, leaveId: string,
  input: z.infer<typeof leavePatch>) {
  const current = await db.leaveRequest.findFirst({
    where: { id: leaveId, organizationId: access.organizationId, employee: employeeScope(access) },
    select: { status: true, employeeId: true, type: true, holidayCalendarId: true, supportingDocumentId: true, startDate: true, endDate: true }
  });
  if (!current) throw new ApiError(404, "not_found");
  if (input.supportingDocumentId && !await db.employeeDocument.findFirst({ where: { id: input.supportingDocumentId, organizationId: access.organizationId, employeeId: current.employeeId, deletedAt: null, status: { notIn: ["REJECTED", "EXPIRED"] } }, select: { id: true } })) throw new ApiError(422, "invalid_reference");
  const transitions: Record<string, string[]> = {
    PENDING: ["PENDING", "APPROVED", "REJECTED", "CANCELLED"],
    APPROVED: ["APPROVED", "CANCELLED"], REJECTED: ["REJECTED"], CANCELLED: ["CANCELLED"]
  };
  if (!transitions[current.status]?.includes(input.status)) throw new ApiError(409, "invalid_status_transition");
  if (input.status === "APPROVED") {
    await ensureLeaveDoesNotOverlap(db, access.organizationId, current.employeeId, current.startDate, current.endDate, leaveId);
  }
  const days = await countLeaveDays(db, current.holidayCalendarId, current.startDate, current.endDate);
  const year = current.startDate.getUTCFullYear();
  const balance = await db.leaveBalance.findFirst({
    where: { organizationId: access.organizationId, employeeId: current.employeeId, year, policy: { type: current.type, active: true } },
    orderBy: { updatedAt: "desc" }, select: { id: true, allocatedDays: true, carriedDays: true, usedDays: true }
  });
  if (balance && input.status === "APPROVED" && current.status !== "APPROVED"
      && balance.usedDays + days > balance.allocatedDays + balance.carriedDays) {
    throw new ApiError(409, "leave_balance_insufficient");
  }
  const row = await db.leaveRequest.update({
    where: { id: leaveId }, data: { status: input.status, supportingDocumentId: input.supportingDocumentId === undefined ? undefined : input.supportingDocumentId, reason: input.reason === undefined ? undefined : input.reason }, select: leaveSelect
  });
  if (balance && input.status === "APPROVED" && current.status !== "APPROVED") {
    await db.leaveBalance.update({ where: { id: balance.id }, data: { usedDays: { increment: days } } });
  } else if (balance && current.status === "APPROVED" && input.status === "CANCELLED") {
    await db.leaveBalance.update({ where: { id: balance.id }, data: { usedDays: { decrement: days } } });
  }
  return leaveResult(row);
}

export async function deleteLeaveRequest(db: Db, access: Access, leaveId: string) {
  return updateLeaveRequest(db, access, leaveId, { status: "CANCELLED" });
}

const dependentSelect = {
  id: true, employeeId: true, firstName: true, lastName: true, relation: true, birthDate: true, isEligible: true, deletedAt: true,
  employee: { select: { employeeNumber: true, firstName: true, lastName: true, establishmentId: true } }
} as const;

function dependentResult(row: { id: string; employeeId: string; firstName: string; lastName: string; relation: string; birthDate: Date | null; isEligible: boolean; deletedAt: Date | null; employee: { employeeNumber: string; firstName: string; lastName: string; establishmentId: string | null } }) {
  return {
    id: row.id, employeeId: row.employeeId, employeeNumber: row.employee.employeeNumber,
    employeeFirstName: row.employee.firstName, employeeLastName: row.employee.lastName,
    establishmentId: row.employee.establishmentId, firstName: row.firstName, lastName: row.lastName,
    relation: row.relation, birthDate: row.birthDate?.toISOString().slice(0, 10) ?? null, isEligible: row.isEligible,
    deletedAt: row.deletedAt?.toISOString() ?? null
  };
}

export async function dependents(db: Db, access: Access, query: z.infer<typeof dependentPage>) {
  const { where, ...options } = paging(query);
  const rows = await db.dependent.findMany({
    ...options, select: dependentSelect,
      where: { ...where, organizationId: access.organizationId, employeeId: query.employeeId, deletedAt: null, employee: employeeScope(access) }
  });
  return result(rows.map(dependentResult), query.limit);
}

export async function dependent(db: Db, access: Access, dependentId: string) {
  const row = await db.dependent.findFirst({ where: { id: dependentId, organizationId: access.organizationId, employee: employeeScope(access) }, select: dependentSelect });
  if (!row) throw new ApiError(404, "not_found");
  return dependentResult(row);
}

export function createDependent(db: Db, access: Access, key: string, input: z.infer<typeof dependentInput>) {
  return createOnce(db, access, "dependents", key, input, async resourceId => {
    const target = await db.employee.findFirst({ where: { id: input.employeeId, ...employeeScope(access) }, select: { id: true } });
    if (!target) throw new ApiError(422, "invalid_reference");
    await db.dependent.create({
      data: { id: resourceId, organizationId: access.organizationId, employeeId: input.employeeId,
        firstName: input.firstName, lastName: input.lastName, relation: input.relation,
        birthDate: input.birthDate ? new Date(`${input.birthDate}T00:00:00.000Z`) : undefined, isEligible: input.isEligible }, select: { id: true }
    });
  });
}

export async function updateDependent(db: Db, access: Access, dependentId: string,
  input: z.infer<typeof dependentPatch>) {
  const current = await db.dependent.findFirst({ where: { id: dependentId, organizationId: access.organizationId, employee: employeeScope(access) }, select: { id: true, deletedAt: true } });
  if (!current) throw new ApiError(404, "not_found");
  if (current.deletedAt) throw new ApiError(409, "already_deleted");
  const row = await db.dependent.update({
    where: { id: dependentId },
    data: { firstName: input.firstName, lastName: input.lastName, relation: input.relation,
      birthDate: input.birthDate === undefined ? undefined : input.birthDate ? new Date(`${input.birthDate}T00:00:00.000Z`) : null,
      isEligible: input.isEligible }, select: dependentSelect
  });
  return dependentResult(row);
}

export async function deleteDependent(db: Db, access: Access, dependentId: string) {
  const current = await db.dependent.findFirst({ where: { id: dependentId, organizationId: access.organizationId, employee: employeeScope(access) }, select: { deletedAt: true } });
  if (!current) throw new ApiError(404, "not_found");
  if (current.deletedAt) throw new ApiError(409, "already_deleted");
  const row = await db.dependent.update({ where: { id: dependentId }, data: { deletedAt: new Date(), isEligible: false }, select: dependentSelect });
  return dependentResult(row);
}

export async function workforceSummary(db: Db, access: Access) {
  const employeeWhere = { organizationId: access.organizationId, establishmentId: scopedEstablishments(access) };
  const [byStatus, activeContracts, pendingLeave, eligibleDependents] = await Promise.all([
    db.employee.groupBy({ by: ["status"], where: employeeWhere, _count: { _all: true } }),
    db.contract.count({ where: { organizationId: access.organizationId, status: "ACTIVE", employee: employeeWhere } }),
    db.leaveRequest.count({ where: { organizationId: access.organizationId, status: "PENDING", employee: employeeWhere } }),
    db.dependent.count({ where: { organizationId: access.organizationId, isEligible: true, deletedAt: null, employee: employeeWhere } })
  ]);
  const employeesByStatus = Object.fromEntries(byStatus.map(row => [row.status, row._count._all]));
  return {
    organizationId: access.organizationId,
    employeeCount: Object.values(employeesByStatus).reduce((total, count) => total + count, 0),
    employeesByStatus, activeContracts, pendingLeaveRequests: pendingLeave, eligibleDependents
  };
}

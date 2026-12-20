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

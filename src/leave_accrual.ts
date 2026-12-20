import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { ApiError } from "./errors.js";
import type { Access } from "./workforce.js";

type Db = Prisma.TransactionClient;
const id = z.string().uuid();
const page = z.object({ limit: z.string().regex(/^(?:[1-9]\d?|100)$/).default("25").transform(Number), cursor: id.optional() }).strict();
export const accrualRunPage = page;
export const accrualRunInput = z.object({ policyId: id, year: z.number().int().min(2000).max(2200) }).strict();
const runSelect = { id: true, policyId: true, year: true, createdCount: true, skippedCount: true, createdAt: true } as const;
const pageResult = <T extends { id: string }>(rows: T[], limit: number) => ({ items: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1].id : null });
const once = (db: Db, a: Access, key: string, body: object, insert: (rid: string) => Promise<void>) => { const where = { organizationId: a.organizationId, membershipId: a.membershipId, operation: "leave-accrual-runs", key }; const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex"); const rid = randomUUID(); return db.creationReceipt.createMany({ data: [{ ...where, requestHash: hash, resourceId: rid }], skipDuplicates: true }).then(async r => { if (!r.count) { const p = await db.creationReceipt.findUniqueOrThrow({ where: { organizationId_membershipId_operation_key: where } }); if (p.requestHash !== hash) throw new ApiError(409, "idempotency_conflict"); return { id: p.resourceId }; } await insert(rid); return { id: rid }; }); };
export async function accrualRuns(db: Db, a: Access, q: z.infer<typeof page>) { const rows = await db.leaveAccrualRun.findMany({ take: q.limit + 1, orderBy: { id: "asc" }, where: { organizationId: a.organizationId, id: q.cursor ? { gt: q.cursor } : undefined }, select: runSelect }); return pageResult(rows, q.limit); }
export async function accrualRun(db: Db, a: Access, runId: string) { const row = await db.leaveAccrualRun.findFirst({ where: { id: runId, organizationId: a.organizationId }, select: runSelect }); if (!row) throw new ApiError(404, "not_found"); return row; }
export const createAccrualRun = (db: Db, a: Access, key: string, input: z.infer<typeof accrualRunInput>) => once(db, a, key, input, async rid => {
  if (a.establishments) throw new ApiError(403, "forbidden");
  const policy = await db.leavePolicy.findFirst({ where: { id: input.policyId, organizationId: a.organizationId, active: true }, select: { id: true, annualDays: true, carryOverLimit: true, accrualEnabled: true } });
  if (!policy) throw new ApiError(422, "invalid_reference");
  if (!policy.accrualEnabled) throw new ApiError(422, "accrual_disabled");
  const employees = await db.employee.findMany({ where: { organizationId: a.organizationId, archivedAt: null }, select: { id: true } });
  let createdCount = 0; let skippedCount = 0;
  for (const employee of employees) {
    const existing = await db.leaveBalance.findUnique({ where: { organizationId_employeeId_policyId_year: { organizationId: a.organizationId, employeeId: employee.id, policyId: policy.id, year: input.year } }, select: { id: true } });
    if (existing) { skippedCount += 1; continue; }
    const previous = await db.leaveBalance.findUnique({ where: { organizationId_employeeId_policyId_year: { organizationId: a.organizationId, employeeId: employee.id, policyId: policy.id, year: input.year - 1 } }, select: { allocatedDays: true, carriedDays: true, usedDays: true } });
    const available = previous ? Math.max(0, previous.allocatedDays + previous.carriedDays - previous.usedDays) : 0;
    const carriedDays = Math.min(available, policy.carryOverLimit);
    await db.leaveBalance.create({ data: { id: randomUUID(), organizationId: a.organizationId, employeeId: employee.id, policyId: policy.id, year: input.year, allocatedDays: policy.annualDays, carriedDays, usedDays: 0 }, select: { id: true } });
    createdCount += 1;
  }
  await db.leaveAccrualRun.create({ data: { id: rid, organizationId: a.organizationId, policyId: policy.id, year: input.year, createdCount, skippedCount }, select: { id: true } });
});

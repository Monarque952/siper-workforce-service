import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { ApiError } from "./errors.js";
import type { Access } from "./workforce.js";

type Db = Prisma.TransactionClient;
const id = z.string().uuid();
const text = z.string().trim().min(1).max(160);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const page = z.object({ limit: z.string().regex(/^(?:[1-9]\d?|100)$/).default("25").transform(Number), cursor: id.optional() }).strict();
export const overtimeRulePage = page;
const thresholds = z.object({ weeklyMinutesThreshold: z.number().int().min(1).max(10080), dailyMinutesThreshold: z.number().int().min(1).max(1440).optional(), multiplierPercent: z.number().int().min(100).max(500).default(125) }).strict();
export const overtimeRuleInput = z.object({ name: text, ...thresholds.shape, active: z.boolean().default(true) }).strict().superRefine((v, c) => { if (v.dailyMinutesThreshold && v.dailyMinutesThreshold > v.weeklyMinutesThreshold) c.addIssue({ code: "custom", path: ["dailyMinutesThreshold"], message: "Daily threshold cannot exceed weekly threshold" }); });
export const overtimeRulePatch = z.object({ name: text.optional(), ...thresholds.partial().shape, active: z.boolean().optional() }).strict().refine(v => Object.keys(v).length > 0, "At least one field is required");
export const timeSummaryQuery = z.object({ employeeId: id, dateFrom: day, dateTo: day, ruleId: id.optional() }).strict().superRefine((v, c) => { if (v.dateTo < v.dateFrom) c.addIssue({ code: "custom", path: ["dateTo"], message: "dateTo must not precede dateFrom" }); });
const select = { id: true, name: true, weeklyMinutesThreshold: true, dailyMinutesThreshold: true, multiplierPercent: true, active: true, createdAt: true, updatedAt: true } as const;
const pageResult = <T extends { id: string }>(rows: T[], limit: number) => ({ items: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1].id : null });
const once = (db: Db, a: Access, key: string, body: object, insert: (rid: string) => Promise<void>) => { const where = { organizationId: a.organizationId, membershipId: a.membershipId, operation: "overtime-rules", key }; const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex"); const rid = randomUUID(); return db.creationReceipt.createMany({ data: [{ ...where, requestHash: hash, resourceId: rid }], skipDuplicates: true }).then(async r => { if (!r.count) { const p = await db.creationReceipt.findUniqueOrThrow({ where: { organizationId_membershipId_operation_key: where } }); if (p.requestHash !== hash) throw new ApiError(409, "idempotency_conflict"); return { id: p.resourceId }; } await insert(rid); return { id: rid }; }); };
const scope = (a: Access) => ({ organizationId: a.organizationId });
const employeeScope = (a: Access) => ({ organizationId: a.organizationId, archivedAt: null, establishmentId: a.establishments ? { in: a.establishments } : undefined });
export async function overtimeRules(db: Db, a: Access, q: z.infer<typeof page>) { const rows = await db.overtimeRule.findMany({ take: q.limit + 1, orderBy: { id: "asc" }, where: { ...scope(a), id: q.cursor ? { gt: q.cursor } : undefined }, select }); return pageResult(rows, q.limit); }
export async function overtimeRule(db: Db, a: Access, ruleId: string) { const row = await db.overtimeRule.findFirst({ where: { id: ruleId, ...scope(a) }, select }); if (!row) throw new ApiError(404, "not_found"); return row; }
export const createOvertimeRule = (db: Db, a: Access, key: string, input: z.infer<typeof overtimeRuleInput>) => once(db, a, key, input, async rid => { await db.overtimeRule.create({ data: { id: rid, organizationId: a.organizationId, ...input }, select: { id: true } }); });
export async function updateOvertimeRule(db: Db, a: Access, ruleId: string, input: z.infer<typeof overtimeRulePatch>) { const current = await overtimeRule(db, a, ruleId); const merged = { name: input.name ?? current.name, weeklyMinutesThreshold: input.weeklyMinutesThreshold ?? current.weeklyMinutesThreshold, dailyMinutesThreshold: input.dailyMinutesThreshold === undefined ? current.dailyMinutesThreshold ?? undefined : input.dailyMinutesThreshold, multiplierPercent: input.multiplierPercent ?? current.multiplierPercent, active: input.active ?? current.active }; overtimeRuleInput.parse(merged); return db.overtimeRule.update({ where: { id: ruleId }, data: input, select }); }
export async function deleteOvertimeRule(db: Db, a: Access, ruleId: string) { return updateOvertimeRule(db, a, ruleId, { active: false }); }
function weekStart(workDate: Date) { const date = new Date(workDate); const offset = (date.getUTCDay() + 6) % 7; date.setUTCDate(date.getUTCDate() - offset); return date.toISOString().slice(0, 10); }
export async function timeSummary(db: Db, a: Access, query: z.infer<typeof timeSummaryQuery>) {
  const employee = await db.employee.findFirst({ where: { id: query.employeeId, ...employeeScope(a) }, select: { id: true } });
  if (!employee) throw new ApiError(404, "not_found");
  const rule = query.ruleId ? await db.overtimeRule.findFirst({ where: { id: query.ruleId, organizationId: a.organizationId, active: true }, select }) : await db.overtimeRule.findFirst({ where: { organizationId: a.organizationId, active: true }, orderBy: { createdAt: "desc" }, select });
  if (!rule) throw new ApiError(422, "overtime_rule_required");
  const entries = await db.timeEntry.findMany({ where: { organizationId: a.organizationId, employeeId: query.employeeId, status: "APPROVED", deletedAt: null, workDate: { gte: new Date(`${query.dateFrom}T00:00:00.000Z`), lte: new Date(`${query.dateTo}T00:00:00.000Z`) } }, select: { workDate: true, startAt: true, endAt: true, kind: true } });
  let approvedMinutes = 0; let explicitOvertimeMinutes = 0;
  const regularByDay = new Map<string, number>();
  for (const entry of entries) {
    const minutes = Math.max(0, Math.round((entry.endAt.getTime() - entry.startAt.getTime()) / 60_000));
    approvedMinutes += minutes;
    if (entry.kind === "OVERTIME") explicitOvertimeMinutes += minutes;
    else regularByDay.set(entry.workDate.toISOString().slice(0, 10), (regularByDay.get(entry.workDate.toISOString().slice(0, 10)) ?? 0) + minutes);
  }
  let dailyOvertimeMinutes = 0; const regularEligibleByWeek = new Map<string, number>();
  for (const [date, minutes] of regularByDay) { const eligible = rule.dailyMinutesThreshold ? Math.min(minutes, rule.dailyMinutesThreshold) : minutes; dailyOvertimeMinutes += minutes - eligible; const week = weekStart(new Date(`${date}T00:00:00.000Z`)); regularEligibleByWeek.set(week, (regularEligibleByWeek.get(week) ?? 0) + eligible); }
  let weeklyOvertimeMinutes = 0;
  for (const minutes of regularEligibleByWeek.values()) weeklyOvertimeMinutes += Math.max(0, minutes - rule.weeklyMinutesThreshold);
  const overtimeMinutes = explicitOvertimeMinutes + dailyOvertimeMinutes + weeklyOvertimeMinutes;
  return { employeeId: query.employeeId, dateFrom: query.dateFrom, dateTo: query.dateTo, rule, approvedMinutes, regularMinutes: approvedMinutes - overtimeMinutes, overtimeMinutes };
}

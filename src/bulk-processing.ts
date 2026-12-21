import { randomUUID } from "node:crypto";
import { Prisma, type Prisma as PrismaTypes, type PrismaClient } from "@prisma/client";
import { getObject, putObject } from "./object-storage.js";

type Db = PrismaTypes.TransactionClient;
type DbClient = PrismaClient;
type CsvRow = { rowNumber: number; values: Record<string, string>; raw: string };
type EmployeeRow = { employeeNumber: string; firstName: string; lastName: string; establishmentId: string; departmentId: string | null; positionId: string | null; email: string | null; phone: string | null; birthDate: string | null };
const employeeHeaders = ["employeeNumber", "firstName", "lastName", "establishmentId", "departmentId", "positionId", "email", "phone", "birthDate"];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const day = /^\d{4}-\d{2}-\d{2}$/;

function parseCsv(text: string): { headers: string[]; rows: CsvRow[] } {
  const records: string[][] = [];
  let record: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]!;
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') { value += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else value += character;
    } else if (character === '"' && value.length === 0) quoted = true;
    else if (character === ",") { record.push(value.trim()); value = ""; }
    else if (character === "\n") { record.push(value.trim().replace(/\r$/, "")); records.push(record); record = []; value = ""; }
    else value += character;
  }
  if (quoted) throw new Error("csv_unclosed_quote");
  if (value.length || record.length) { record.push(value.trim().replace(/\r$/, "")); records.push(record); }
  while (records.length && records[records.length - 1]!.every(cell => cell === "")) records.pop();
  if (!records.length || !records[0]!.length) throw new Error("csv_header_missing");
  const headers = records[0]!.map(header => header.trim());
  if (new Set(headers).size !== headers.length || !employeeHeaders.slice(0, 4).every(header => headers.includes(header))) throw new Error("csv_header_invalid");
  const rows = records.slice(1).map((cells, index) => ({ rowNumber: index + 2, raw: cells.join(","), values: Object.fromEntries(headers.map((header, cellIndex) => [header, cells[cellIndex] ?? ""])) }));
  return { headers, rows };
}

function employeeFrom(row: CsvRow): EmployeeRow {
  const value = (field: string) => row.values[field]?.trim() || null;
  return {
    employeeNumber: value("employeeNumber") ?? "", firstName: value("firstName") ?? "", lastName: value("lastName") ?? "",
    establishmentId: value("establishmentId") ?? "", departmentId: value("departmentId"), positionId: value("positionId"),
    email: value("email"), phone: value("phone"), birthDate: value("birthDate")
  };
}

async function validateEmployeeRows(db: Db, organizationId: string, rows: CsvRow[]) {
  const establishments = new Set((await db.establishment.findMany({ where: { organizationId, active: true }, select: { id: true } })).map(row => row.id));
  const departments = new Set((await db.department.findMany({ where: { organizationId, active: true }, select: { id: true } })).map(row => row.id));
  const positions = new Set((await db.position.findMany({ where: { organizationId, active: true }, select: { id: true } })).map(row => row.id));
  const employeeNumbers = new Set((await db.employee.findMany({ where: { organizationId }, select: { employeeNumber: true } })).map(row => row.employeeNumber));
  const seen = new Set<string>();
  const valid: Array<{ csv: CsvRow; employee: EmployeeRow }> = [];
  const errors: Array<{ rowNumber: number; field: string | null; code: string; message: string; rawValue: string | null }> = [];
  for (const csv of rows) {
    const employee = employeeFrom(csv);
    const add = (field: string | null, code: string, message: string, rawValue: string | null = null) => errors.push({ rowNumber: csv.rowNumber, field, code, message, rawValue });
    if (!employee.employeeNumber) add("employeeNumber", "REQUIRED", "employeeNumber is required");
    else if (seen.has(employee.employeeNumber) || employeeNumbers.has(employee.employeeNumber)) add("employeeNumber", "DUPLICATE", "employeeNumber already exists", employee.employeeNumber);
    else seen.add(employee.employeeNumber);
    if (!employee.firstName) add("firstName", "REQUIRED", "firstName is required");
    if (!employee.lastName) add("lastName", "REQUIRED", "lastName is required");
    if (!uuid.test(employee.establishmentId) || !establishments.has(employee.establishmentId)) add("establishmentId", "INVALID_REFERENCE", "establishmentId must reference an active establishment", employee.establishmentId);
    if (employee.departmentId && (!uuid.test(employee.departmentId) || !departments.has(employee.departmentId))) add("departmentId", "INVALID_REFERENCE", "departmentId must reference an active department", employee.departmentId);
    if (employee.positionId && (!uuid.test(employee.positionId) || !positions.has(employee.positionId))) add("positionId", "INVALID_REFERENCE", "positionId must reference an active position", employee.positionId);
    if (employee.email && !email.test(employee.email)) add("email", "INVALID_EMAIL", "email is invalid", employee.email);
    if (employee.birthDate && !day.test(employee.birthDate)) add("birthDate", "INVALID_DATE", "birthDate must use YYYY-MM-DD", employee.birthDate);
    if (!errors.some(error => error.rowNumber === csv.rowNumber)) valid.push({ csv, employee });
  }
  return { valid, errors };
}

export async function previewEmployees(db: Db, organizationId: string, jobId: string, body: Buffer) {
  const parsed = parseCsv(body.toString("utf8"));
  const validation = await validateEmployeeRows(db, organizationId, parsed.rows);
  await db.bulkJobError.deleteMany({ where: { organizationId, jobId } });
  if (validation.errors.length) await db.bulkJobError.createMany({ data: validation.errors.map(error => ({ id: randomUUID(), organizationId, jobId, rowNumber: error.rowNumber, field: error.field, code: error.code, message: error.message, rawValue: error.rawValue })) });
  const row = await db.bulkJob.update({ where: { id: jobId }, data: { status: "PREVIEWED", rowCount: parsed.rows.length, processedCount: 0, errorCount: validation.errors.length, errorSummary: { validRows: validation.valid.length, invalidRows: new Set(validation.errors.map(error => error.rowNumber)).size } as Prisma.InputJsonValue }, select: { rowCount: true, errorCount: true } });
  return row;
}

function csvEscape(value: string | null) { const text = value ?? ""; return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }
function exportRow(row: { employeeNumber: string; firstName: string; lastName: string; establishmentId: string | null; departmentId: string | null; positionId: string | null; email: string | null; phone: string | null; birthDate: Date | null }) { return [row.employeeNumber, row.firstName, row.lastName, row.establishmentId, row.departmentId, row.positionId, row.email, row.phone, row.birthDate?.toISOString().slice(0, 10) ?? null].map(csvEscape).join(","); }

async function failJob(db: DbClient, jobId: string, code: string, message: string) {
  await db.bulkJob.update({ where: { id: jobId }, data: { status: "FAILED", completedAt: new Date(), errorSummary: { code, message } } });
}

async function processImport(db: DbClient, job: { id: string; organizationId: string; inputObjectKey: string | null; rowCount: number }) {
  if (!job.inputObjectKey) throw new Error("bulk_input_object_missing");
  const content = await getObject(job.inputObjectKey);
  const parsed = parseCsv(content.toString("utf8"));
  const validation = await db.$transaction(async tx => validateEmployeeRows(tx, job.organizationId, parsed.rows));
  if (validation.errors.length) throw new Error("bulk_preview_errors_present");
  await db.$transaction(async tx => {
    for (const item of validation.valid) {
      const employee = await tx.employee.create({ data: { organizationId: job.organizationId, employeeNumber: item.employee.employeeNumber, firstName: item.employee.firstName, lastName: item.employee.lastName, establishmentId: item.employee.establishmentId, departmentId: item.employee.departmentId, positionId: item.employee.positionId, email: item.employee.email, phone: item.employee.phone, birthDate: item.employee.birthDate ? new Date(`${item.employee.birthDate}T00:00:00.000Z`) : undefined }, select: { id: true } });
      await tx.bulkJobMutation.create({ data: { id: randomUUID(), organizationId: job.organizationId, jobId: job.id, resourceType: "employees", resourceId: employee.id, action: "CREATED" }, select: { id: true } });
    }
  });
  await db.bulkJob.update({ where: { id: job.id }, data: { status: "SUCCEEDED", rowCount: parsed.rows.length, processedCount: parsed.rows.length, errorCount: 0, completedAt: new Date(), errorSummary: Prisma.JsonNull, rollbackReference: `bulk:${job.id}:transaction-rollback` } });
}

export async function rollbackBulkImport(db: Db, organizationId: string, jobId: string) {
  const job = await db.bulkJob.findFirst({ where: { organizationId, id: jobId }, select: { status: true, kind: true, resourceType: true, completedAt: true } });
  if (!job) throw new Error("bulk_job_not_found");
  if (job.kind !== "IMPORT" || job.resourceType !== "employees") throw new Error("bulk_rollback_not_supported");
  if (job.status !== "SUCCEEDED" || !job.completedAt) throw new Error("bulk_job_not_succeeded");
  const mutations = await db.bulkJobMutation.findMany({ where: { organizationId, jobId, rolledBackAt: null }, select: { id: true, resourceId: true } });
  if (!mutations.length) throw new Error("bulk_already_rolled_back");
  const employees = await db.employee.findMany({ where: { organizationId, id: { in: mutations.map(mutation => mutation.resourceId) } }, select: { id: true, status: true, archivedAt: true, updatedAt: true } });
  if (employees.length !== mutations.length || employees.some(employee => employee.status !== "ACTIVE" || employee.archivedAt || employee.updatedAt > job.completedAt!)) throw new Error("bulk_rollback_conflict");
  const now = new Date();
  await db.employee.updateMany({ where: { organizationId, id: { in: mutations.map(mutation => mutation.resourceId) }, status: "ACTIVE", archivedAt: null }, data: { status: "INACTIVE", archivedAt: now } });
  await db.bulkJobMutation.updateMany({ where: { organizationId, jobId, rolledBackAt: null }, data: { rolledBackAt: now } });
  return db.bulkJob.update({ where: { id: jobId }, data: { rollbackReference: `bulk:${jobId}:rolled-back`, errorSummary: { rolledBackCount: mutations.length } as Prisma.InputJsonValue }, select: { id: true, rollbackReference: true } });
}

async function processExport(db: DbClient, job: { id: string; organizationId: string }) {
  const rows = await db.employee.findMany({ where: { organizationId: job.organizationId }, orderBy: { employeeNumber: "asc" }, select: { employeeNumber: true, firstName: true, lastName: true, establishmentId: true, departmentId: true, positionId: true, email: true, phone: true, birthDate: true } });
  const csv = `${employeeHeaders.join(",")}\n${rows.map(exportRow).join("\n")}\n`;
  const outputObjectKey = `bulk/${job.organizationId}/${job.id}/output.csv`;
  await putObject(outputObjectKey, Buffer.from(csv, "utf8"));
  await db.bulkJob.update({ where: { id: job.id }, data: { status: "SUCCEEDED", rowCount: rows.length, processedCount: rows.length, errorCount: 0, outputObjectKey, completedAt: new Date(), errorSummary: Prisma.JsonNull } });
}

async function processBulkJob(db: DbClient, job: { id: string; organizationId: string; kind: "IMPORT" | "EXPORT"; resourceType: string; inputObjectKey: string | null; rowCount: number }) {
  try {
    if (job.resourceType !== "employees") throw new Error("bulk_resource_not_supported");
    if (job.kind === "IMPORT") await processImport(db, job);
    else await processExport(db, job);
  } catch (error) {
    await failJob(db, job.id, error instanceof Error ? error.message : "bulk_processing_failed", "Bulk job processing failed");
  }
}

export async function processBulkJobs(db: DbClient, limit: number) {
  const queued = await db.bulkJob.findMany({ where: { status: "QUEUED" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: limit, select: { id: true, organizationId: true, kind: true, resourceType: true, inputObjectKey: true, rowCount: true } });
  let processed = 0;
  for (const candidate of queued) {
    const claimed = await db.bulkJob.updateMany({ where: { id: candidate.id, status: "QUEUED" }, data: { status: "RUNNING", startedAt: new Date() } });
    if (!claimed.count) continue;
    await processBulkJob(db, candidate);
    processed += 1;
  }
  return processed;
}

import { randomUUID } from "node:crypto";
import { Prisma, type Prisma as PrismaTypes, type PrismaClient } from "@prisma/client";
import { getObject, putObject } from "./object-storage.js";

type Db = PrismaTypes.TransactionClient;
type DbClient = PrismaClient;
type CsvRow = { rowNumber: number; values: Record<string, string>; raw: string };
type EmployeeRow = { employeeNumber: string; firstName: string; lastName: string; establishmentId: string; departmentId: string | null; positionId: string | null; email: string | null; phone: string | null; birthDate: string | null };
type ContractRow = { employeeNumber: string; type: "PERMANENT" | "FIXED_TERM" | "INTERNSHIP" | "OTHER"; startDate: string; endDate: string | null };
type AttendanceRow = { employeeNumber: string; date: string; checkIn: string | null; checkOut: string | null; status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED"; note: string | null };
const employeeHeaders = ["employeeNumber", "firstName", "lastName", "establishmentId", "departmentId", "positionId", "email", "phone", "birthDate"];
const contractHeaders = ["employeeNumber", "type", "startDate", "endDate"];
const attendanceHeaders = ["employeeNumber", "date", "checkIn", "checkOut", "status", "note"];
const contractTypes = new Set<ContractRow["type"]>(["PERMANENT", "FIXED_TERM", "INTERNSHIP", "OTHER"]);
const attendanceStatuses = new Set<AttendanceRow["status"]>(["PRESENT", "ABSENT", "LATE", "EXCUSED"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const day = /^\d{4}-\d{2}-\d{2}$/;

function parseCsv(text: string, requiredHeaders: string[]): { headers: string[]; rows: CsvRow[] } {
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
  if (new Set(headers).size !== headers.length || !requiredHeaders.every(header => headers.includes(header))) throw new Error("csv_header_invalid");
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
  const parsed = parseCsv(body.toString("utf8"), employeeHeaders.slice(0, 4));
  const validation = await validateEmployeeRows(db, organizationId, parsed.rows);
  await db.bulkJobError.deleteMany({ where: { organizationId, jobId } });
  if (validation.errors.length) await db.bulkJobError.createMany({ data: validation.errors.map(error => ({ id: randomUUID(), organizationId, jobId, rowNumber: error.rowNumber, field: error.field, code: error.code, message: error.message, rawValue: error.rawValue })) });
  const row = await db.bulkJob.update({ where: { id: jobId }, data: { status: "PREVIEWED", rowCount: parsed.rows.length, processedCount: 0, errorCount: validation.errors.length, errorSummary: { validRows: validation.valid.length, invalidRows: new Set(validation.errors.map(error => error.rowNumber)).size } as Prisma.InputJsonValue }, select: { rowCount: true, errorCount: true } });
  return row;
}

function contractFrom(row: CsvRow): ContractRow {
  const value = (field: string) => row.values[field]?.trim() || null;
  return {
    employeeNumber: value("employeeNumber") ?? "",
    type: (value("type") ?? "") as ContractRow["type"],
    startDate: value("startDate") ?? "",
    endDate: value("endDate")
  };
}

function overlaps(startDate: string, endDate: string | null, otherStart: Date, otherEnd: Date | null) {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = endDate ? new Date(`${endDate}T00:00:00.000Z`) : new Date("9999-12-31T00:00:00.000Z");
  return start <= (otherEnd ?? new Date("9999-12-31T00:00:00.000Z")) && end >= otherStart;
}

async function validateContractRows(db: Db, organizationId: string, rows: CsvRow[]) {
  const numbers = [...new Set(rows.map(row => contractFrom(row).employeeNumber).filter(Boolean))];
  const employees = await db.employee.findMany({ where: { organizationId, employeeNumber: { in: numbers }, status: "ACTIVE", archivedAt: null }, select: { id: true, employeeNumber: true } });
  const employeesByNumber = new Map(employees.map(employee => [employee.employeeNumber, employee]));
  const existing = await db.contract.findMany({ where: { organizationId, status: { in: ["ACTIVE", "EXPIRED"] } }, select: { employeeId: true, startDate: true, endDate: true } });
  const valid: Array<{ csv: CsvRow; contract: ContractRow; employeeId: string }> = [];
  const errors: Array<{ rowNumber: number; field: string | null; code: string; message: string; rawValue: string | null }> = [];
  for (const csv of rows) {
    const contract = contractFrom(csv);
    const add = (field: string | null, code: string, message: string, rawValue: string | null = null) => errors.push({ rowNumber: csv.rowNumber, field, code, message, rawValue });
    const employee = employeesByNumber.get(contract.employeeNumber);
    if (!employee) add("employeeNumber", "INVALID_REFERENCE", "employeeNumber must reference an active employee", contract.employeeNumber);
    if (!contractTypes.has(contract.type)) add("type", "INVALID_ENUM", "type is invalid", contract.type);
    if (!day.test(contract.startDate)) add("startDate", "INVALID_DATE", "startDate must use YYYY-MM-DD", contract.startDate);
    if (contract.endDate && !day.test(contract.endDate)) add("endDate", "INVALID_DATE", "endDate must use YYYY-MM-DD", contract.endDate);
    if (day.test(contract.startDate) && contract.endDate && day.test(contract.endDate) && contract.endDate < contract.startDate) add("endDate", "INVALID_RANGE", "endDate must be on or after startDate", contract.endDate);
    if (employee && day.test(contract.startDate) && (!contract.endDate || day.test(contract.endDate)) && !errors.some(error => error.rowNumber === csv.rowNumber)) {
      const current = existing.filter(item => item.employeeId === employee.id);
      const imported = valid.filter(item => item.employeeId === employee.id);
      if (current.some(item => overlaps(contract.startDate, contract.endDate, item.startDate, item.endDate)) || imported.some(item => overlaps(contract.startDate, contract.endDate, new Date(`${item.contract.startDate}T00:00:00.000Z`), item.contract.endDate ? new Date(`${item.contract.endDate}T00:00:00.000Z`) : null))) add("startDate", "CONTRACT_OVERLAP", "contract overlaps an existing or imported contract");
    }
    if (!errors.some(error => error.rowNumber === csv.rowNumber) && employee) valid.push({ csv, contract, employeeId: employee.id });
  }
  return { valid, errors };
}

export async function previewContracts(db: Db, organizationId: string, jobId: string, body: Buffer) {
  const parsed = parseCsv(body.toString("utf8"), contractHeaders);
  const validation = await validateContractRows(db, organizationId, parsed.rows);
  await db.bulkJobError.deleteMany({ where: { organizationId, jobId } });
  if (validation.errors.length) await db.bulkJobError.createMany({ data: validation.errors.map(error => ({ id: randomUUID(), organizationId, jobId, rowNumber: error.rowNumber, field: error.field, code: error.code, message: error.message, rawValue: error.rawValue })) });
  return db.bulkJob.update({ where: { id: jobId }, data: { status: "PREVIEWED", rowCount: parsed.rows.length, processedCount: 0, errorCount: validation.errors.length, errorSummary: { validRows: validation.valid.length, invalidRows: new Set(validation.errors.map(error => error.rowNumber)).size } as Prisma.InputJsonValue }, select: { rowCount: true, errorCount: true } });
}

function attendanceFrom(row: CsvRow): AttendanceRow {
  const value = (field: string) => row.values[field]?.trim() || null;
  return { employeeNumber: value("employeeNumber") ?? "", date: value("date") ?? "", checkIn: value("checkIn"), checkOut: value("checkOut"), status: (value("status") ?? "") as AttendanceRow["status"], note: value("note") };
}

async function validateAttendanceRows(db: Db, organizationId: string, rows: CsvRow[]) {
  const parsed = rows.map(row => ({ csv: row, attendance: attendanceFrom(row) }));
  const numbers = [...new Set(parsed.map(row => row.attendance.employeeNumber).filter(Boolean))];
  const employees = await db.employee.findMany({ where: { organizationId, employeeNumber: { in: numbers }, status: "ACTIVE", archivedAt: null }, select: { id: true, employeeNumber: true } });
  const employeesByNumber = new Map(employees.map(employee => [employee.employeeNumber, employee]));
  const dates = parsed.filter(row => day.test(row.attendance.date)).map(row => new Date(`${row.attendance.date}T00:00:00.000Z`));
  const existing = dates.length ? await db.attendance.findMany({ where: { organizationId, deletedAt: null, date: { in: dates } }, select: { employeeId: true, date: true } }) : [];
  const existingKeys = new Set(existing.map(row => `${row.employeeId}:${row.date.toISOString().slice(0, 10)}`));
  const seen = new Set<string>();
  const valid: Array<{ csv: CsvRow; attendance: AttendanceRow; employeeId: string }> = [];
  const errors: Array<{ rowNumber: number; field: string | null; code: string; message: string; rawValue: string | null }> = [];
  for (const { csv, attendance } of parsed) {
    const add = (field: string | null, code: string, message: string, rawValue: string | null = null) => errors.push({ rowNumber: csv.rowNumber, field, code, message, rawValue });
    const employee = employeesByNumber.get(attendance.employeeNumber);
    if (!employee) add("employeeNumber", "INVALID_REFERENCE", "employeeNumber must reference an active employee", attendance.employeeNumber);
    if (!day.test(attendance.date)) add("date", "INVALID_DATE", "date must use YYYY-MM-DD", attendance.date);
    if (!attendanceStatuses.has(attendance.status)) add("status", "INVALID_ENUM", "status is invalid", attendance.status);
    if (attendance.checkIn && Number.isNaN(Date.parse(attendance.checkIn))) add("checkIn", "INVALID_TIMESTAMP", "checkIn must be a valid timestamp", attendance.checkIn);
    if (attendance.checkOut && Number.isNaN(Date.parse(attendance.checkOut))) add("checkOut", "INVALID_TIMESTAMP", "checkOut must be a valid timestamp", attendance.checkOut);
    if (attendance.checkIn && attendance.checkOut && !Number.isNaN(Date.parse(attendance.checkIn)) && !Number.isNaN(Date.parse(attendance.checkOut)) && Date.parse(attendance.checkOut) < Date.parse(attendance.checkIn)) add("checkOut", "INVALID_RANGE", "checkOut must be on or after checkIn", attendance.checkOut);
    if (employee && day.test(attendance.date) && !errors.some(error => error.rowNumber === csv.rowNumber)) {
      const key = `${employee.id}:${attendance.date}`;
      if (seen.has(key) || existingKeys.has(key)) add("date", "DUPLICATE", "attendance already exists for this employee and date", attendance.date);
      else seen.add(key);
    }
    if (!errors.some(error => error.rowNumber === csv.rowNumber) && employee) valid.push({ csv, attendance, employeeId: employee.id });
  }
  return { valid, errors };
}

export async function previewAttendance(db: Db, organizationId: string, jobId: string, body: Buffer) {
  const parsed = parseCsv(body.toString("utf8"), attendanceHeaders.slice(0, 2).concat(attendanceHeaders.slice(4)));
  const validation = await validateAttendanceRows(db, organizationId, parsed.rows);
  await db.bulkJobError.deleteMany({ where: { organizationId, jobId } });
  if (validation.errors.length) await db.bulkJobError.createMany({ data: validation.errors.map(error => ({ id: randomUUID(), organizationId, jobId, rowNumber: error.rowNumber, field: error.field, code: error.code, message: error.message, rawValue: error.rawValue })) });
  return db.bulkJob.update({ where: { id: jobId }, data: { status: "PREVIEWED", rowCount: parsed.rows.length, processedCount: 0, errorCount: validation.errors.length, errorSummary: { validRows: validation.valid.length, invalidRows: new Set(validation.errors.map(error => error.rowNumber)).size } as Prisma.InputJsonValue }, select: { rowCount: true, errorCount: true } });
}

function csvEscape(value: string | null) { const text = value ?? ""; return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }
function exportRow(row: { employeeNumber: string; firstName: string; lastName: string; establishmentId: string | null; departmentId: string | null; positionId: string | null; email: string | null; phone: string | null; birthDate: Date | null }) { return [row.employeeNumber, row.firstName, row.lastName, row.establishmentId, row.departmentId, row.positionId, row.email, row.phone, row.birthDate?.toISOString().slice(0, 10) ?? null].map(csvEscape).join(","); }

async function failJob(db: DbClient, jobId: string, code: string, message: string) {
  await db.bulkJob.update({ where: { id: jobId }, data: { status: "FAILED", completedAt: new Date(), errorSummary: { code, message } } });
}

async function processImport(db: DbClient, job: { id: string; organizationId: string; inputObjectKey: string | null; rowCount: number }) {
  if (!job.inputObjectKey) throw new Error("bulk_input_object_missing");
  const content = await getObject(job.inputObjectKey);
  const parsed = parseCsv(content.toString("utf8"), employeeHeaders.slice(0, 4));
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

async function processContractImport(db: DbClient, job: { id: string; organizationId: string; inputObjectKey: string | null; rowCount: number }) {
  if (!job.inputObjectKey) throw new Error("bulk_input_object_missing");
  const parsed = parseCsv((await getObject(job.inputObjectKey)).toString("utf8"), contractHeaders);
  const validation = await db.$transaction(async tx => validateContractRows(tx, job.organizationId, parsed.rows));
  if (validation.errors.length) throw new Error("bulk_preview_errors_present");
  await db.$transaction(async tx => {
    for (const item of validation.valid) {
      const contract = await tx.contract.create({ data: { id: randomUUID(), organizationId: job.organizationId, employeeId: item.employeeId, type: item.contract.type, startDate: new Date(`${item.contract.startDate}T00:00:00.000Z`), endDate: item.contract.endDate ? new Date(`${item.contract.endDate}T00:00:00.000Z`) : undefined }, select: { id: true } });
      await tx.bulkJobMutation.create({ data: { id: randomUUID(), organizationId: job.organizationId, jobId: job.id, resourceType: "contracts", resourceId: contract.id, action: "CREATED" }, select: { id: true } });
    }
  });
  await db.bulkJob.update({ where: { id: job.id }, data: { status: "SUCCEEDED", rowCount: parsed.rows.length, processedCount: parsed.rows.length, errorCount: 0, completedAt: new Date(), errorSummary: Prisma.JsonNull, rollbackReference: `bulk:${job.id}:transaction-rollback` } });
}

async function processAttendanceImport(db: DbClient, job: { id: string; organizationId: string; inputObjectKey: string | null; rowCount: number }) {
  if (!job.inputObjectKey) throw new Error("bulk_input_object_missing");
  const parsed = parseCsv((await getObject(job.inputObjectKey)).toString("utf8"), attendanceHeaders.slice(0, 2).concat(attendanceHeaders.slice(4)));
  const validation = await db.$transaction(async tx => validateAttendanceRows(tx, job.organizationId, parsed.rows));
  if (validation.errors.length) throw new Error("bulk_preview_errors_present");
  await db.$transaction(async tx => {
    for (const item of validation.valid) {
      const attendance = await tx.attendance.create({ data: { id: randomUUID(), organizationId: job.organizationId, employeeId: item.employeeId, date: new Date(`${item.attendance.date}T00:00:00.000Z`), checkIn: item.attendance.checkIn ? new Date(item.attendance.checkIn) : undefined, checkOut: item.attendance.checkOut ? new Date(item.attendance.checkOut) : undefined, status: item.attendance.status, note: item.attendance.note }, select: { id: true } });
      await tx.bulkJobMutation.create({ data: { id: randomUUID(), organizationId: job.organizationId, jobId: job.id, resourceType: "attendance", resourceId: attendance.id, action: "CREATED" }, select: { id: true } });
    }
  });
  await db.bulkJob.update({ where: { id: job.id }, data: { status: "SUCCEEDED", rowCount: parsed.rows.length, processedCount: parsed.rows.length, errorCount: 0, completedAt: new Date(), errorSummary: Prisma.JsonNull, rollbackReference: `bulk:${job.id}:transaction-rollback` } });
}

export async function rollbackBulkImport(db: Db, organizationId: string, jobId: string) {
  const job = await db.bulkJob.findFirst({ where: { organizationId, id: jobId }, select: { status: true, kind: true, resourceType: true, completedAt: true } });
  if (!job) throw new Error("bulk_job_not_found");
  if (job.kind !== "IMPORT" || !["employees", "contracts", "attendance"].includes(job.resourceType)) throw new Error("bulk_rollback_not_supported");
  if (job.status !== "SUCCEEDED" || !job.completedAt) throw new Error("bulk_job_not_succeeded");
  const mutations = await db.bulkJobMutation.findMany({ where: { organizationId, jobId, rolledBackAt: null }, select: { id: true, resourceId: true } });
  if (!mutations.length) throw new Error("bulk_already_rolled_back");
  const now = new Date();
  if (job.resourceType === "employees") {
    const employees = await db.employee.findMany({ where: { organizationId, id: { in: mutations.map(mutation => mutation.resourceId) } }, select: { id: true, status: true, archivedAt: true, updatedAt: true } });
    if (employees.length !== mutations.length || employees.some(employee => employee.status !== "ACTIVE" || employee.archivedAt || employee.updatedAt > job.completedAt!)) throw new Error("bulk_rollback_conflict");
    await db.employee.updateMany({ where: { organizationId, id: { in: mutations.map(mutation => mutation.resourceId) }, status: "ACTIVE", archivedAt: null }, data: { status: "INACTIVE", archivedAt: now } });
  } else if (job.resourceType === "contracts") {
    const contracts = await db.contract.findMany({ where: { organizationId, id: { in: mutations.map(mutation => mutation.resourceId) } }, select: { id: true, status: true, endDate: true, updatedAt: true } });
    if (contracts.length !== mutations.length || contracts.some(contract => contract.status !== "ACTIVE" || contract.updatedAt > job.completedAt!)) throw new Error("bulk_rollback_conflict");
    await db.contract.updateMany({ where: { organizationId, id: { in: mutations.map(mutation => mutation.resourceId) }, status: "ACTIVE" }, data: { status: "TERMINATED", endDate: now } });
  } else {
    const attendance = await db.attendance.findMany({ where: { organizationId, id: { in: mutations.map(mutation => mutation.resourceId) } }, select: { id: true, deletedAt: true, updatedAt: true } });
    if (attendance.length !== mutations.length || attendance.some(row => row.deletedAt || row.updatedAt > job.completedAt!)) throw new Error("bulk_rollback_conflict");
    await db.attendance.updateMany({ where: { organizationId, id: { in: mutations.map(mutation => mutation.resourceId) }, deletedAt: null }, data: { deletedAt: now } });
  }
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

async function processContractExport(db: DbClient, job: { id: string; organizationId: string }) {
  const rows = await db.contract.findMany({ where: { organizationId: job.organizationId }, orderBy: { id: "asc" }, select: { type: true, startDate: true, endDate: true, employee: { select: { employeeNumber: true } } } });
  const csv = `${contractHeaders.join(",")}\n${rows.map(row => [row.employee.employeeNumber, row.type, row.startDate.toISOString().slice(0, 10), row.endDate?.toISOString().slice(0, 10) ?? null].map(csvEscape).join(",")).join("\n")}\n`;
  const outputObjectKey = `bulk/${job.organizationId}/${job.id}/output.csv`;
  await putObject(outputObjectKey, Buffer.from(csv, "utf8"));
  await db.bulkJob.update({ where: { id: job.id }, data: { status: "SUCCEEDED", rowCount: rows.length, processedCount: rows.length, errorCount: 0, outputObjectKey, completedAt: new Date(), errorSummary: Prisma.JsonNull } });
}

async function processAttendanceExport(db: DbClient, job: { id: string; organizationId: string }) {
  const rows = await db.attendance.findMany({ where: { organizationId: job.organizationId, deletedAt: null }, orderBy: [{ date: "asc" }, { id: "asc" }], select: { date: true, checkIn: true, checkOut: true, status: true, note: true, employee: { select: { employeeNumber: true } } } });
  const csv = `${attendanceHeaders.join(",")}\n${rows.map(row => [row.employee.employeeNumber, row.date.toISOString().slice(0, 10), row.checkIn?.toISOString() ?? null, row.checkOut?.toISOString() ?? null, row.status, row.note].map(csvEscape).join(",")).join("\n")}\n`;
  const outputObjectKey = `bulk/${job.organizationId}/${job.id}/output.csv`;
  await putObject(outputObjectKey, Buffer.from(csv, "utf8"));
  await db.bulkJob.update({ where: { id: job.id }, data: { status: "SUCCEEDED", rowCount: rows.length, processedCount: rows.length, errorCount: 0, outputObjectKey, completedAt: new Date(), errorSummary: Prisma.JsonNull } });
}

async function processBulkJob(db: DbClient, job: { id: string; organizationId: string; kind: "IMPORT" | "EXPORT"; resourceType: string; inputObjectKey: string | null; rowCount: number }) {
  try {
    if (!["employees", "contracts", "attendance"].includes(job.resourceType)) throw new Error("bulk_resource_not_supported");
    if (job.resourceType === "employees") {
      if (job.kind === "IMPORT") await processImport(db, job);
      else await processExport(db, job);
    } else if (job.resourceType === "contracts") {
      if (job.kind === "IMPORT") await processContractImport(db, job);
      else await processContractExport(db, job);
    } else if (job.kind === "IMPORT") await processAttendanceImport(db, job);
    else await processAttendanceExport(db, job);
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

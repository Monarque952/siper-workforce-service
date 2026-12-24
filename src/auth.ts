import { createHash, randomBytes, scrypt as nodeScrypt, timingSafeEqual } from "node:crypto";
import type { Prisma, PrismaClient, PrincipalKind } from "@prisma/client";
import { ApiError } from "./errors.js";

const scrypt = (password: string, salt: string, length: number) => new Promise<Buffer>((resolve, reject) => {
  nodeScrypt(password, salt, length, { N: 16384, r: 8, p: 1 }, (error, derived) => error ? reject(error) : resolve(derived));
});
const LOCAL_ISSUER = "siper.local";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const LOGIN_LOCK_THRESHOLD = 5;
const LOGIN_LOCK_DURATION_MS = 15 * 60 * 1000;
type Db = PrismaClient | Prisma.TransactionClient;

export type Principal = { issuer: string; subject: string; kind: "HUMAN" | "SERVICE" };
export type Authenticate = (header: string | undefined) => Promise<Principal>;

function normalizeEmail(email: string) { return email.trim().toLowerCase(); }
const emailLabelPattern = /^[A-Za-z0-9-]+$/;
export function validateEmail(email: string) {
  const separator = email.indexOf("@");
  const domain = separator >= 0 ? email.slice(separator + 1) : "";
  const local = separator >= 0 ? email.slice(0, separator) : "";
  const labels = domain.split(".");
  const validDomain = labels.length >= 2 && labels.every(label => label.length > 0 && label.length <= 63 && emailLabelPattern.test(label) && !label.startsWith("-") && !label.endsWith("-"));
  if (email.length === 0 || email.length > 320 || separator <= 0 || separator !== email.lastIndexOf("@") || /\s/.test(email) || local.length > 64 || !validDomain) throw new ApiError(400, "invalid_email");
}
function tokenHash(token: string) { return createHash("sha256").update(token).digest("hex"); }

export async function recordAuthAudit(db: Db, action: string, correlationId: string, accountId?: string, outcome: "SUCCEEDED" | "FAILED" = "SUCCEEDED", metadata?: Record<string, string | number | boolean | null>) {
  await db.authAuditEvent.create({ data: { accountId, action, correlationId, outcome, metadata: metadata as Prisma.InputJsonValue | undefined } });
}

export async function hashPassword(password: string) {
  if (password.length < 12 || password.length > 200) throw new ApiError(400, "invalid_password");
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

async function verifyPassword(password: string, encoded: string) {
  if (password.length > 200) return false;
  const [algorithm, salt, expectedHex] = encoded.split("$");
  if (algorithm !== "scrypt" || !salt || !expectedHex || !/^[0-9a-f]{128}$/i.test(expectedHex)) return false;
  const actual = await scrypt(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}

function bearer(header: string | undefined) {
  const token = /^Bearer ([^\s,]+)$/i.exec(header ?? "")?.[1];
  if (!token || token.length < 32) throw new ApiError(401, "unauthorized");
  return token;
}

export function localAuthenticator(db: PrismaClient): Authenticate {
  return async header => {
    const token = bearer(header);
    const session = await db.authSession.findUnique({ where: { tokenHash: tokenHash(token) }, include: { account: { include: { identity: true } } } });
    if (!session || session.expiresAt <= new Date() || !session.account.active || !session.account.identity?.active) throw new ApiError(401, "unauthorized");
    await db.authSession.update({ where: { id: session.id }, data: { lastUsedAt: new Date() } });
    return { issuer: LOCAL_ISSUER, subject: session.account.identity.subject, kind: session.account.kind };
  };
}

export async function createLocalAccount(db: PrismaClient, input: { email: string; displayName: string; password: string; kind?: PrincipalKind }) {
  const email = normalizeEmail(input.email);
  const passwordHash = await hashPassword(input.password);
  const kind = input.kind ?? "HUMAN";
  return db.$transaction(tx => createLocalAccountRecord(tx, { ...input, email, kind }, passwordHash));
}

export async function createLocalAccountRecord(db: Db, input: { id?: string; email: string; displayName: string; kind: PrincipalKind }, passwordHash: string) {
  validateEmail(input.email);
  if (input.displayName.trim().length < 1 || input.displayName.trim().length > 160) throw new ApiError(400, "invalid_display_name");
  const account = await db.localAccount.create({ data: { id: input.id, email: normalizeEmail(input.email), displayName: input.displayName.trim(), passwordHash, kind: input.kind } });
  const identity = await db.externalIdentity.create({ data: { issuer: LOCAL_ISSUER, subject: account.id, kind: input.kind, accountId: account.id } });
  return { account, identity };
}

export async function loginLocal(db: PrismaClient, emailInput: string, password: string) {
  const email = normalizeEmail(emailInput);
  validateEmail(email);
  const account = await db.localAccount.findUnique({ where: { email }, include: { identity: true } });
  if (!account || !account.active || !account.identity?.active || (account.lockedUntil !== null && account.lockedUntil > new Date())) throw new ApiError(401, "invalid_credentials");
  if (!(await verifyPassword(password, account.passwordHash))) {
    const failedLoginCount = account.failedLoginCount + 1;
    await db.localAccount.update({ where: { id: account.id }, data: { failedLoginCount, lockedUntil: failedLoginCount >= LOGIN_LOCK_THRESHOLD ? new Date(Date.now() + LOGIN_LOCK_DURATION_MS) : null } });
    throw new ApiError(401, "invalid_credentials");
  }
  if (account.failedLoginCount > 0 || account.lockedUntil !== null) await db.localAccount.update({ where: { id: account.id }, data: { failedLoginCount: 0, lockedUntil: null } });
  const token = randomBytes(32).toString("base64url");
  const session = await db.authSession.create({ data: { accountId: account.id, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + SESSION_TTL_MS) } });
  return { accessToken: token, tokenType: "Bearer", expiresAt: session.expiresAt.toISOString(), account: { id: account.id, email: account.email, displayName: account.displayName, kind: account.kind } };
}

export async function revokeLocalSession(db: PrismaClient, header: string | undefined) {
  const token = bearer(header);
  await db.authSession.deleteMany({ where: { tokenHash: tokenHash(token) } });
}

export async function changeLocalPassword(db: PrismaClient, accountId: string, currentPassword: string, nextPassword: string) {
  const account = await db.localAccount.findUnique({ where: { id: accountId } });
  if (!account || !(await verifyPassword(currentPassword, account.passwordHash))) throw new ApiError(401, "invalid_credentials");
  const passwordHash = await hashPassword(nextPassword);
  await db.$transaction(async tx => {
    await tx.localAccount.update({ where: { id: accountId }, data: { passwordHash } });
    await tx.authSession.deleteMany({ where: { accountId } });
  });
}

export async function revokeAllLocalSessions(db: PrismaClient, accountId: string) {
  await db.authSession.deleteMany({ where: { accountId } });
}

export async function cleanupExpiredLocalSessions(db: PrismaClient) {
  return db.authSession.deleteMany({ where: { expiresAt: { lte: new Date() } } });
}

export { LOCAL_ISSUER };

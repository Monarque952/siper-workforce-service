import { createHash, randomBytes, scrypt as nodeScrypt, timingSafeEqual } from "node:crypto";
import type { Prisma, PrismaClient, PrincipalKind } from "@prisma/client";
import { ApiError } from "./errors.js";

const scrypt = (password: string, salt: string, length: number) => new Promise<Buffer>((resolve, reject) => {
  nodeScrypt(password, salt, length, { N: 16384, r: 8, p: 1 }, (error, derived) => error ? reject(error) : resolve(derived));
});
const LOCAL_ISSUER = "siper.local";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
type Db = PrismaClient | Prisma.TransactionClient;

export type Principal = { issuer: string; subject: string; kind: "HUMAN" | "SERVICE" };
export type Authenticate = (header: string | undefined) => Promise<Principal>;

function normalizeEmail(email: string) { return email.trim().toLowerCase(); }
function tokenHash(token: string) { return createHash("sha256").update(token).digest("hex"); }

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
    return { issuer: LOCAL_ISSUER, subject: session.account.identity.subject, kind: session.account.kind };
  };
}

export async function createLocalAccount(db: PrismaClient, input: { email: string; displayName: string; password: string; kind?: PrincipalKind }) {
  const email = normalizeEmail(input.email);
  const passwordHash = await hashPassword(input.password);
  const kind = input.kind ?? "HUMAN";
  return db.$transaction(tx => createLocalAccountRecord(tx, { ...input, email, kind }, passwordHash));
}

export async function createLocalAccountRecord(db: Db, input: { email: string; displayName: string; kind: PrincipalKind }, passwordHash: string) {
  if (input.displayName.trim().length < 1 || input.displayName.trim().length > 160) throw new ApiError(400, "invalid_display_name");
  const account = await db.localAccount.create({ data: { email: normalizeEmail(input.email), displayName: input.displayName.trim(), passwordHash, kind: input.kind } });
  const identity = await db.externalIdentity.create({ data: { issuer: LOCAL_ISSUER, subject: account.id, kind: input.kind, accountId: account.id } });
  return { account, identity };
}

export async function loginLocal(db: PrismaClient, emailInput: string, password: string) {
  const account = await db.localAccount.findUnique({ where: { email: normalizeEmail(emailInput) }, include: { identity: true } });
  if (!account || !account.active || !account.identity?.active || !(await verifyPassword(password, account.passwordHash))) throw new ApiError(401, "invalid_credentials");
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

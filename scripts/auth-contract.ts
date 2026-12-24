import assert from "node:assert/strict";
import { hashPassword, localAuthenticator, loginLocal } from "../src/auth.js";
import { ApiError } from "../src/errors.js";

const passwordHash = await hashPassword("correct horse battery staple");
const account = { id: "account-1", email: "admin@siper.local", displayName: "Admin", passwordHash, kind: "HUMAN" as const, active: true, failedLoginCount: 0, lockedUntil: null,
  identity: { id: "identity-1", subject: "account-1", active: true, kind: "HUMAN" as const } };
let createdToken = "a".repeat(43);
const fakeDb = {
  localAccount: { findUnique: async () => account, update: async () => account },
  authSession: {
    create: async () => ({ expiresAt: new Date(Date.now() + 3600000) }),
    findUnique: async () => ({ id: "session-1", expiresAt: new Date(Date.now() + 3600000), account }),
    update: async () => ({})
  }
} as never;

const result = await loginLocal(fakeDb, account.email, "correct horse battery staple");
createdToken = result.accessToken;
assert.equal(result.account.email, account.email);
const authenticate = localAuthenticator(fakeDb);
assert.deepEqual(await authenticate(`Bearer ${createdToken}`), { issuer: "siper.local", subject: "account-1", kind: "HUMAN" });
await assert.rejects(() => authenticate(undefined), (error: unknown) => error instanceof ApiError && error.status === 401);
console.log("Local SIPER authentication checks passed");

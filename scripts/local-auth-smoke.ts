import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { PrismaClient } from "@prisma/client";
import { buildApp } from "../src/app.js";
import { createLocalAccount, localAuthenticator, loginLocal } from "../src/auth.js";

const database = await PGlite.create();
const migrations = "prisma/migrations";
for (const entry of (await readdir(migrations, { withFileTypes: true })).filter(item => item.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
  await database.exec(await readFile(`${migrations}/${entry.name}/migration.sql`, "utf8"));
}
const socket = new PGLiteSocketServer({ db: database, port: 0, host: "127.0.0.1", maxConnections: 1 });
await socket.start();
const db = new PrismaClient({ datasourceUrl: `postgresql://postgres@${socket.getServerConn()}/postgres?connection_limit=1&sslmode=disable` });
const admin = await createLocalAccount(db, { email: "admin@siper.local", displayName: "Admin", password: "correct horse battery staple" });
const organization = await db.organization.create({ data: { name: "Auth smoke organization" } });
await db.membership.create({ data: { organizationId: organization.id, identityId: admin.identity.id, active: true, allEstablishments: true, permissions: ["hr:admin"] } });
const app = buildApp(db, localAuthenticator(db));

try {
  const url = await app.listen({ host: "127.0.0.1", port: 0 });
  const json = (value: unknown) => ({ "content-type": "application/json" });
  const login = await fetch(`${url}/api/v1/auth/login`, { method: "POST", headers: json(null), body: JSON.stringify({ email: "admin@siper.local", password: "correct horse battery staple" }) });
  assert.equal(login.status, 200);
  const credentials = await login.json() as { accessToken: string };
  const auth = { authorization: `Bearer ${credentials.accessToken}` };
  assert.equal((await fetch(`${url}/api/v1/auth/me`, { headers: auth })).status, 200);

  const created = await fetch(`${url}/api/v1/auth/accounts`, {
    method: "POST", headers: { ...auth, "x-tenant-id": organization.id, "idempotency-key": "auth-smoke-account", ...json(null) },
    body: JSON.stringify({ email: "user@siper.local", displayName: "User", password: "another correct password", kind: "HUMAN", active: true, allEstablishments: true, establishmentIds: [], permissions: ["hr:organization:read"] })
  });
  assert.equal(created.status, 201);
  const createdAccount = await created.json() as { account: { id: string } };
  const accounts = await fetch(`${url}/api/v1/auth/accounts`, { headers: { ...auth, "x-tenant-id": organization.id } });
  assert.equal(accounts.status, 200);
  assert((await accounts.json() as { items: Array<{ id: string }> }).items.some(item => item.id === createdAccount.account.id));
  const secondLogin = await fetch(`${url}/api/v1/auth/login`, { method: "POST", headers: json(null), body: JSON.stringify({ email: "user@siper.local", password: "another correct password" }) });
  assert.equal(secondLogin.status, 200);
  const secondCredentials = await secondLogin.json() as { accessToken: string };
  const sessions = await fetch(`${url}/api/v1/auth/accounts/${createdAccount.account.id}/sessions`, { headers: { ...auth, "x-tenant-id": organization.id } });
  assert.equal(sessions.status, 200);
  assert.equal((await sessions.json() as { items: Array<{ id: string }> }).items.length, 1);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const failedLogin = await fetch(`${url}/api/v1/auth/login`, { method: "POST", headers: json(null), body: JSON.stringify({ email: "user@siper.local", password: "wrong password" }) });
    assert.equal(failedLogin.status, 401);
  }
  const lockedLogin = await fetch(`${url}/api/v1/auth/login`, { method: "POST", headers: json(null), body: JSON.stringify({ email: "user@siper.local", password: "another correct password" }) });
  assert.equal(lockedLogin.status, 401);
  const updated = await fetch(`${url}/api/v1/auth/accounts/${createdAccount.account.id}`, { method: "PATCH", headers: { ...auth, "x-tenant-id": organization.id, ...json(null) }, body: JSON.stringify({ displayName: "Updated User" }) });
  assert.equal(updated.status, 200);
  const reset = await fetch(`${url}/api/v1/auth/accounts/${createdAccount.account.id}/reset-password`, { method: "POST", headers: { ...auth, "x-tenant-id": organization.id, ...json(null) }, body: JSON.stringify({ password: "reset correct password" }) });
  assert.equal(reset.status, 200);
  assert.equal((await fetch(`${url}/api/v1/auth/me`, { headers: { authorization: `Bearer ${secondCredentials.accessToken}` } })).status, 401);
  const resetLogin = await fetch(`${url}/api/v1/auth/login`, { method: "POST", headers: json(null), body: JSON.stringify({ email: "user@siper.local", password: "reset correct password" }) });
  assert.equal(resetLogin.status, 200);

  const logout = await fetch(`${url}/api/v1/auth/logout`, { method: "POST", headers: auth });
  assert.equal(logout.status, 200);
  assert.equal((await fetch(`${url}/api/v1/auth/me`, { headers: auth })).status, 401);
  assert((await db.authAuditEvent.count({ where: { action: { in: ["login", "account_create", "account_update", "password_reset", "logout"] } } })) >= 5);
  console.log("Local authentication API smoke checks passed");
} finally {
  await app.close();
  await db.$disconnect();
  await socket.stop();
  await database.close();
}

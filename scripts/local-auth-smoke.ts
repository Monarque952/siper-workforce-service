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
  const secondLogin = await fetch(`${url}/api/v1/auth/login`, { method: "POST", headers: json(null), body: JSON.stringify({ email: "user@siper.local", password: "another correct password" }) });
  assert.equal(secondLogin.status, 200);

  const logout = await fetch(`${url}/api/v1/auth/logout`, { method: "POST", headers: auth });
  assert.equal(logout.status, 200);
  assert.equal((await fetch(`${url}/api/v1/auth/me`, { headers: auth })).status, 401);
  console.log("Local authentication API smoke checks passed");
} finally {
  await app.close();
  await db.$disconnect();
  await socket.stop();
  await database.close();
}

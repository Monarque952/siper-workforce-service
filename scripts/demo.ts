import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { PrismaClient } from "@prisma/client";
import { generateKeyPair, SignJWT } from "jose";
import { tokenVerifier } from "../src/auth.js";
import { buildApp } from "../src/app.js";

if (process.env.NODE_ENV === "production") throw new Error("Local synthetic demo only");
const host = "127.0.0.1";
const issuer = "https://synthetic.siper.invalid";
const keys = await generateKeyPair("RS256");
const database = await PGlite.create();
const migrations = "prisma/migrations";
for (const entry of (await readdir(migrations, { withFileTypes: true })).sort((a,b) => a.name.localeCompare(b.name))) {
  if (entry.isDirectory()) {
    await database.exec(await readFile(migrations + "/" + entry.name + "/migration.sql", "utf8"));
  }
}
const socket = new PGLiteSocketServer({ db: database, port: 0, host, maxConnections: 1 });
await socket.start();
const db = new PrismaClient({
  datasourceUrl: "postgresql://postgres@" + socket.getServerConn() + "/postgres?connection_limit=1&sslmode=disable"
});
const app = buildApp(db, tokenVerifier(issuer, async () => keys.publicKey, ["demo-web"], ["demo-job"]));

async function seed() {
  const org = await db.organization.create({ data: { name: "Demo A" } });
  const organizationId = org.id;
  const other = await db.organization.create({ data: { name: "Demo B" } });
  const north = await db.establishment.create({ data: { organizationId, name: "Nord" } });
  const south = await db.establishment.create({ data: { organizationId, name: "Sud" } });
  const department = await db.department.create({ data: { organizationId, name: "Support" } });
  const position = await db.position.create({ data: { organizationId, name: "Assistant" } });
  for (const site of [north, south]) {
    await db.employee.create({ data: {
      organizationId, establishmentId: site.id, firstName: "Demo", lastName: site.name,
      employeeNumber: "D-" + site.name, departmentId: department.id, positionId: position.id
    } });
  }
  for (const subject of ["operator", "reader", "service"]) {
    const admin = subject === "operator";
    const identity = await db.externalIdentity.create({ data: {
      issuer, subject, kind: subject === "service" ? "SERVICE" : "HUMAN"
    } });
    const membership = await db.membership.create({ data: {
      organizationId, active: true, allEstablishments: admin, identityId: identity.id,
      permissions: ["hr:employees:read", "hr:organization:read", "hr:contracts:read", "hr:attendance:read", "hr:leave:read", "hr:dependents:read", "hr:reports:read", "hr:recruiting:read", "hr:onboarding:read", "hr:documents:read", "hr:offboarding:read", "hr:time:read", "hr:performance:read", "hr:training:read", "hr:expenses:read", "hr:planning:read", "hr:payroll:read", "hr:integrations:read", "hr:compliance:read", "hr:workflows:read", "hr:workflows:write", "hr:notifications:read", "hr:notifications:write",
        ...(admin ? ["hr:employees:write", "hr:organization:write", "hr:contracts:write", "hr:attendance:write", "hr:leave:write", "hr:dependents:write", "hr:recruiting:write", "hr:onboarding:write", "hr:documents:write", "hr:offboarding:write", "hr:time:write", "hr:performance:write", "hr:training:write", "hr:expenses:write", "hr:planning:write", "hr:payroll:write", "hr:integrations:write", "hr:compliance:write", "hr:workflows:write", "hr:notifications:write", "hr:admin"] : [])]
    } });
    if (!admin) {
      await db.establishmentGrant.create({ data: {
        organizationId, membershipId: membership.id, establishmentId: north.id
      } });
    }
  }
  return { organizationId, otherOrganizationId: other.id, north: north.id, south: south.id,
    departmentId: department.id, positionId: position.id };
}

async function sign(subject: string) {
  const service = subject === "service";
  return new SignJWT({
    scope: service ? "siper:service" : "siper:access",
    azp: service ? "demo-job" : "demo-web", typ: "Bearer"
  }).setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(issuer).setSubject(subject).setAudience("siper-api")
    .setIssuedAt().setExpirationTime("5m").sign(keys.privateKey);
}

const file = ".siper-demo/session-" + process.pid + ".json";
let timer: NodeJS.Timeout | undefined;
async function close() {
  clearInterval(timer);
  await app.close();
  await socket.stop();
  await database.close();
  await rm(file, { force: true });
}

try {
  const fixtures = await seed();
  await mkdir(".siper-demo", { recursive: true });
  const url = await app.listen({ host, port: Number(process.env.SIPER_DEMO_PORT ?? 3100) });
  async function refresh() {
    const session = { url, issuer, ...fixtures, operator: await sign("operator"),
      reader: await sign("reader"), service: await sign("service") };
    await writeFile(file, JSON.stringify(session, null, 2), { mode: 0o600 });
  }
  await refresh();
  timer = setInterval(() => void refresh().catch(() => void close()), 240_000);
  console.log("Synthetic SIPER session saved to " + file);
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => void close());
} catch (error) {
  await close();
  throw error;
}

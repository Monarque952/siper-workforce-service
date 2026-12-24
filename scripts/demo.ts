import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { PrismaClient } from "@prisma/client";
import { createLocalAccount, localAuthenticator, loginLocal } from "../src/auth.js";
import { buildApp } from "../src/app.js";

if (process.env.NODE_ENV === "production") throw new Error("Local synthetic demo only");
const host = "127.0.0.1";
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
const app = buildApp(db, localAuthenticator(db));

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
    const kind = subject === "service" ? "SERVICE" : "HUMAN";
    const account = await createLocalAccount(db, { email: `${subject}@demo.siper.local`, displayName: subject, password: `demo-${subject}-password-2026`, kind });
    const identity = account.identity;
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
  await createLocalAccount(db, { email: "member@demo.siper.local", displayName: "Member", password: "demo-member-password-2026" });
  return { organizationId, otherOrganizationId: other.id, north: north.id, south: south.id,
    departmentId: department.id, positionId: position.id, memberEmail: "member@demo.siper.local" };
}

async function sign(subject: string) {
  return (await loginLocal(db, `${subject}@demo.siper.local`, `demo-${subject}-password-2026`)).accessToken;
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
    const session = { url, ...fixtures, operator: await sign("operator"),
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

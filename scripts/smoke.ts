import { spawn } from "node:child_process";
import { readdir, readFile, stat } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";

const startedAt = Date.now();
const child = spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/demo.ts"], {
  cwd: process.cwd(),
  env: { ...process.env, SIPER_DEMO_PORT: "0" },
  stdio: "ignore",
  windowsHide: true
});

function stop() {
  if (!child.killed) child.kill();
}

type DemoSession = {
  url: string;
  operator: string;
  reader: string;
  organizationId: string;
  otherOrganizationId: string;
  north: string;
  south: string;
  departmentId: string;
  positionId: string;
};

async function sessionFile(): Promise<DemoSession> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const files = await readdir(".siper-demo").catch(() => []);
    for (const file of files.filter(name => name.startsWith("session-") && name.endsWith(".json"))) {
      const path = `.siper-demo/${file}`;
      if ((await stat(path)).mtimeMs < startedAt - 1_000) continue;
      const session = JSON.parse(await readFile(path, "utf8")) as Partial<DemoSession>;
      if (session.url && session.operator && session.reader && session.organizationId && session.otherOrganizationId && session.north && session.south && session.departmentId && session.positionId) {
        return session as DemoSession;
      }
    }
    await wait(250);
  }
  throw new Error("The synthetic demo did not publish a session");
}

function headers(token: string, organizationId: string, idempotencyKey?: string) {
  return {
    Authorization: `Bearer ${token}`,
    "X-Tenant-Id": organizationId,
    ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {})
  };
}

try {
  const demo = await sessionFile();
  const health = await fetch(`${demo.url}/health`);
  assert.equal(health.status, 200);
  const index = await fetch(`${demo.url}/api/v1`);
  assert.equal(index.status, 200);

  const unauthenticated = await fetch(`${demo.url}/api/v1/employees`, { headers: { "X-Tenant-Id": demo.organizationId } });
  assert.equal(unauthenticated.status, 401);

  const reader = headers(demo.reader, demo.organizationId);
  const visible = await fetch(`${demo.url}/api/v1/employees`, { headers: reader });
  assert.equal(visible.status, 200);
  const visibleBody = await visible.json() as { items: Array<{ establishmentId: string }> };
  assert.equal(visibleBody.items.length, 1);
  assert.equal(visibleBody.items[0]?.establishmentId, demo.north);

  const deniedWrite = await fetch(`${demo.url}/api/v1/employees`, {
    method: "POST", headers: { ...reader, "Content-Type": "application/json", "Idempotency-Key": "reader-create" },
    body: JSON.stringify({ employeeNumber: "CI-DENIED", firstName: "CI", lastName: "Denied", establishmentId: demo.north })
  });
  assert.equal(deniedWrite.status, 403);

  const key = `ci-${startedAt}`;
  const payload = { employeeNumber: `CI-${startedAt}`, firstName: "CI", lastName: "Smoke", establishmentId: demo.south, departmentId: demo.departmentId, positionId: demo.positionId };
  const operator = headers(demo.operator, demo.organizationId, key);
  const created = await fetch(`${demo.url}/api/v1/employees`, { method: "POST", headers: { ...operator, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  assert.equal(created.status, 201);
  const createdBody = await created.json() as { id: string };
  assert.match(createdBody.id, /^[0-9a-f-]{36}$/i);

  const replay = await fetch(`${demo.url}/api/v1/employees`, { method: "POST", headers: { ...operator, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  assert.equal(replay.status, 201);
  assert.deepEqual(await replay.json(), createdBody);

  const conflict = await fetch(`${demo.url}/api/v1/employees`, { method: "POST", headers: { ...operator, "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, lastName: "Changed" }) });
  assert.equal(conflict.status, 409);

  const crossOrganization = await fetch(`${demo.url}/api/v1/employees`, { headers: headers(demo.operator, demo.otherOrganizationId) });
  assert.equal(crossOrganization.status, 403);
  console.log("SIPER smoke checks passed");
} finally {
  stop();
}

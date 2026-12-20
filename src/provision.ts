import { PrismaClient } from "@prisma/client";

const args = process.argv.slice(2);
function value(name: string) { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; }
function values(name: string) {
  const result: string[] = [];
  for (let index = 0; index < args.length; index += 1) if (args[index] === name && args[index + 1]) result.push(args[index + 1]!);
  return result;
}
function fail(message: string): never { console.error(`Provisioning refused: ${message}`); process.exit(2); }
function transactionFail(message: string): never { throw new Error(`Provisioning refused: ${message}`); }

if (args.includes("--help") || args.length === 0) {
  console.log(`Usage: npm run db:provision -- --confirm PROVISION --issuer <https-url> --subject <sub> [options]

Required:
  --confirm PROVISION             Explicit destructive-scope acknowledgement
  --issuer <https-url>            Exact Auth issuer stored as the identity key
  --subject <subject>             Exact Auth subject stored as the identity key

Organization:
  --organization-name <name>      Create a new organization
  --organization-id <uuid>        Use an existing organization instead

Membership:
  --kind HUMAN|SERVICE            Principal kind (default HUMAN)
  --all-establishments            Grant organization-wide scope
  --establishment <uuid>          Repeat for each establishment grant
  --permissions <a,b,c>           Comma-separated SIPER permissions (default hr:admin)
  --inactive                      Create the membership inactive

This command is intended for a trusted operator or deployment job. It is not an HTTP
bootstrap endpoint and never accepts passwords, tokens or client secrets.`);
  process.exit(0);
}

if (value("--confirm") !== "PROVISION") fail("pass --confirm PROVISION explicitly");
const issuer = value("--issuer");
const subject = value("--subject");
const organizationName = value("--organization-name");
const organizationId = value("--organization-id");
const kind = value("--kind") ?? "HUMAN";
const allEstablishments = args.includes("--all-establishments");
const establishmentIds = values("--establishment");
const permissions = (value("--permissions") ?? "hr:admin").split(",").map(item => item.trim()).filter(Boolean);

if (!issuer || !subject) fail("--issuer and --subject are required");
if (!issuer.startsWith("https://")) fail("--issuer must use HTTPS");
if (subject.length > 500) fail("--subject is too long");
if (organizationName && (organizationName.trim().length === 0 || organizationName.length > 120)) fail("--organization-name must contain 1 to 120 characters");
if (!organizationName && !organizationId) fail("choose --organization-name or --organization-id");
if (organizationName && organizationId) fail("do not combine organization creation and selection");
if (!allEstablishments && establishmentIds.length === 0) fail("choose --all-establishments or at least one --establishment");
if (!( ["HUMAN", "SERVICE"] as const).includes(kind as "HUMAN" | "SERVICE")) fail("--kind must be HUMAN or SERVICE");
if (permissions.length === 0 || permissions.length > 100 || permissions.some(item => !/^[a-z][a-z0-9:._-]*$/.test(item))) fail("permissions must be valid SIPER permission names");

const db = new PrismaClient();
try {
  const result = await db.$transaction(async tx => {
    let organization: { id: string; name: string };
    if (organizationId) {
      const existing = await tx.organization.findUnique({ where: { id: organizationId }, select: { id: true, name: true, active: true } });
      if (!existing) transactionFail("organization not found");
      if (!existing.active) transactionFail("organization is inactive");
      organization = existing;
    } else {
      organization = await tx.organization.create({ data: { name: organizationName! }, select: { id: true, name: true } });
    }
    const existingIdentity = await tx.externalIdentity.findUnique({ where: { issuer_subject: { issuer, subject } }, select: { id: true, kind: true } });
    if (existingIdentity && existingIdentity.kind !== kind) transactionFail("existing identity has a different principal kind");
    const identity = existingIdentity ?? await tx.externalIdentity.create({ data: { issuer, subject, kind: kind as "HUMAN" | "SERVICE" }, select: { id: true } });
    const existingMembership = await tx.membership.findUnique({ where: { organizationId_identityId: { organizationId: organization.id, identityId: identity.id } }, select: { id: true } });
    if (existingMembership) transactionFail("membership already exists; use the authenticated membership PATCH workflow");
    if (!allEstablishments) {
      const count = await tx.establishment.count({ where: { organizationId: organization.id, id: { in: establishmentIds }, active: true } });
      if (count !== establishmentIds.length) transactionFail("one or more establishment IDs are missing or inactive");
    }
    const membership = await tx.membership.create({
      data: { organizationId: organization.id, identityId: identity.id, active: !args.includes("--inactive"), allEstablishments,
        permissions, grants: allEstablishments ? undefined : { create: establishmentIds.map(establishmentId => ({ organizationId: organization.id, establishmentId })) } },
      select: { id: true, active: true }
    });
    return { organization, membership, identity: { issuer, subject, kind } };
  });
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Provisioning failed");
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
try {
  const identities = await db.externalIdentity.findMany({
    where: { NOT: { issuer: "siper.local" } },
    select: { id: true, issuer: true, subject: true, kind: true, active: true, accountId: true }
  });
  const report = {
    source: "ExternalIdentity",
    localIssuer: "siper.local",
    scanned: identities.length,
    mapped: identities.filter(identity => identity.accountId !== null).length,
    unmapped: identities.filter(identity => identity.accountId === null).length,
    identities
  };
  console.log(JSON.stringify(report, null, 2));
} finally {
  await db.$disconnect();
}

import { PrismaClient } from "@prisma/client";
import { buildApp } from "./app.js";
import { configuredVerifier } from "./auth.js";

const app = buildApp(new PrismaClient(), configuredVerifier());
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";

try {
  await app.listen({ port, host });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => void app.close());
  }
} catch {
  app.log.error("Cannot start SIPER");
  await app.close();
  process.exitCode = 1;
}

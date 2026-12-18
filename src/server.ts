import Fastify from "fastify";
import cors from "@fastify/cors";
import sensible from "@fastify/sensible";

const app = Fastify({ logger: true });

await app.register(cors, { origin: true });
await app.register(sensible);

app.get("/health", async () => ({
  service: "siper-workforce-service",
  status: "ok",
  version: "0.1.0"
}));

app.get("/api/v1", async () => ({
  name: "SIPER Workforce API",
  version: "v1",
  resources: [
    "employees",
    "departments",
    "positions",
    "contracts",
    "attendance",
    "leave-requests",
    "dependents",
    "reports"
  ]
}));

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

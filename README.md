# SIPER

SIPER (Système Informatisé du Personnel et des Ressources humaines) is a modular REST microservice for administrative workforce management.

The service is designed to be integrated into larger products through an API. It focuses on employee records, organizational assignments, contracts, attendance, leave, dependents and administrative reports.

## Scope

The current development build provides a directory with employee creation, listing and lookup, plus creation and listing of establishments, departments and positions. The full roadmap includes the following modules.

- employee records;
- departments and positions;
- employment contracts;
- attendance and absences;
- leave requests;
- family dependents;
- API-ready reporting boundaries.

Payroll, production operations, inventory, equipment management and biometric integrations are intentionally outside the initial scope.

## Technical direction

- TypeScript;
- Fastify;
- Prisma;
- PostgreSQL;
- REST API;
- Docker-ready;
- independent authentication boundary;
- provider-neutral external identity mapping;
- versioned OpenAPI contract;
- tenant-ready data boundaries.

## Integration and evolution

SIPER is autonomous and does not depend on a particular client application or frontend framework. It integrates through HTTPS, JSON and versioned REST endpoints. Its compatibility contract with Monarque Auth is documented in [docs/CONNECT-COMPATIBILITY.md](docs/CONNECT-COMPATIBILITY.md).

- [API and local walkthrough](docs/API.md)
- [Expanded SIRH roadmap](docs/HR-SUITE-ROADMAP.md)
- [OpenAPI contract](openapi/openapi.yaml)
- [Authentication boundary](docs/AUTHENTICATION.md)
- [Bootstrap and first administrator](docs/BOOTSTRAP.md)
- [Monarque Auth integration readiness](docs/AUTH-INTEGRATION-READINESS.md)
- [Scalability and evolution plan](docs/SCALABILITY.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Progress tracking](docs/PROGRESS.md)

Monarque Auth provides the global identity boundary while SIPER remains the owner of HR data and HR permissions. No direct database sharing or mobile administrative credential is required.

## Local demo

Use Node.js 24. This command starts an isolated, in-memory PGlite database and a loopback API with synthetic accounts. The signing key and database expire with the process. The demo ignores `DATABASE_URL`.

```bash
npm ci
npm run db:generate
npm run dev:demo
```

Open [the API index](http://127.0.0.1:3100/api/v1) and follow the [PowerShell walkthrough](docs/API.md). The session file contains short-lived demo credentials. Keep it local.

## Persistent development database

Copy `.env.example` to `.env` for a fresh local database. Run these commands after dependency installation and client generation.

```bash
docker compose up -d postgres
npm run db:deploy
npm run dev
```

The default address is `http://127.0.0.1:3000`. `GET /health`, `GET /health/ready` and `GET /api/v1` are public. The persistent server requires an explicitly configured verifier and provisioned SIPER memberships for business requests. See [authorization](docs/AUTHENTICATION.md). Use synthetic data until integration is qualified.

`npm run lint` checks TypeScript for the server and demo. `npm run build` compiles the server into `dist/`. Run `npm run db:generate` after schema changes with the API stopped to release the Prisma engine on Windows. Migrations run separately from server startup.

The asynchronous outbox/webhook worker is a separate process on the VPS. Start it after migrations with `npm run worker` (or run one deterministic tick with `npm run worker:once`). Configure webhook secret values through the deployment secret store using the `SIPER_WEBHOOK_SECRET_<SHA256_REFERENCE_PREFIX>` convention; SIPER stores only the reference, never the secret. CI exercises the full worker path against PostgreSQL with an ephemeral signed HTTP receiver.

For the reproducible VPS deployment shape, use [docker-compose.vps.yml](docker-compose.vps.yml) with the [VPS deployment runbook](docs/VPS-DEPLOYMENT.md). PostgreSQL migrations are an explicit `migrate` job; the API and worker remain separate restartable processes.

## License

This repository is publicly readable under the SIPER Source-Available License. Reading the source is permitted. Use, copying, modification, integration, deployment, sublicensing and redistribution require prior written authorization from the copyright holder. See [LICENSE](./LICENSE).

This is not an open-source license.

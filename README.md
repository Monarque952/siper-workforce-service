# SIPER

SIPER (Système Informatisé du Personnel et des Ressources humaines) is a modular REST microservice for administrative workforce management.

The service is designed to be integrated into larger products through an API. It focuses on employee records, organizational assignments, contracts, attendance, leave, dependents and administrative reports.

## Scope

The first presentation backend is frozen and documented in [DEMO-BACKEND-SCOPE.md](docs/DEMO-BACKEND-SCOPE.md). It covers local authentication, organization/catalog administration, employees, contracts, attendance, leave, dependents, reports and the selected SIRH control-plane modules with tenant isolation, permissions, lifecycle states, idempotency and audit coverage.

Payroll calculation, external providers, banking operations, real production secrets and live operational procedures remain outside the presentation scope.

## Technical direction

- TypeScript;
- Fastify;
- Prisma;
- PostgreSQL;
- REST API;
- Docker-ready;
- integrated local authentication boundary;
- revocable PostgreSQL-backed sessions;
- versioned OpenAPI contract;
- tenant-ready data boundaries.

## Integration and evolution

SIPER is autonomous and does not depend on a separate identity provider. It integrates through HTTPS, JSON and versioned REST endpoints. Authentication, account storage and session revocation are owned by SIPER.

- [API and local walkthrough](docs/API.md)
- [Expanded SIRH roadmap](docs/HR-SUITE-ROADMAP.md)
- [OpenAPI contract](openapi/openapi.yaml)
- [Authentication boundary](docs/AUTHENTICATION.md)
- [Bootstrap and first administrator](docs/BOOTSTRAP.md)
- [Scalability and evolution plan](docs/SCALABILITY.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Progress tracking](docs/PROGRESS.md)
- [Backend de démonstration retenu](docs/DEMO-BACKEND-SCOPE.md)

SIPER owns accounts, credentials, sessions, organizations, memberships, employees and HR permissions. No external identity database or credential service is required.

## Local demo

Use Node.js 24. This command starts an isolated, in-memory PGlite database and a loopback API with synthetic accounts. The signing key and database expire with the process. The demo ignores `DATABASE_URL`.

```bash
npm ci
npm run db:generate
npm run dev:demo
```

Open [the API index](http://127.0.0.1:3100/api/v1) and follow the [PowerShell walkthrough](docs/API.md). The session file contains short-lived demo credentials. Keep it local. Before presenting, run `npm run demo:verify`; it executes the complete backend acceptance journey and exits non-zero on a regression.

## Persistent development database

Copy `.env.example` to `.env` for a fresh local database. Run these commands after dependency installation and client generation.

```bash
docker compose up -d postgres
npm run db:deploy
npm run dev
```

The default address is `http://127.0.0.1:3000`. `GET /health`, `GET /health/ready` and `GET /api/v1` are public. The persistent server requires migrated local authentication tables, a provisioned SIPER administrator and organization memberships for business requests. See [authentication](docs/AUTHENTICATION.md).

`npm run lint` checks TypeScript for the server and demo. `npm run build` compiles the server into `dist/`. Run `npm run db:generate` after schema changes with the API stopped to release the Prisma engine on Windows. Migrations run separately from server startup.

The asynchronous outbox/webhook worker is a separate process on the VPS. Start it after migrations with `npm run worker` (or run one deterministic tick with `npm run worker:once`). Configure webhook secret values through the deployment secret store using the `SIPER_WEBHOOK_SECRET_<SHA256_REFERENCE_PREFIX>` convention; SIPER stores only the reference, never the secret. CI exercises the full worker path against PostgreSQL with an ephemeral signed HTTP receiver.

For the reproducible VPS deployment shape, use [docker-compose.vps.yml](docker-compose.vps.yml) with the [VPS deployment runbook](docs/VPS-DEPLOYMENT.md). PostgreSQL migrations are an explicit `migrate` job; the API and worker remain separate restartable processes.

## License

This repository is publicly readable under the SIPER Source-Available License. Reading the source is permitted. Use, copying, modification, integration, deployment, sublicensing and redistribution require prior written authorization from the copyright holder. See [LICENSE](./LICENSE).

This is not an open-source license.

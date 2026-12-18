# SIPER

SIPER (Système Informatisé du Personnel et des Ressources humaines) is a modular REST microservice for administrative workforce management.

The service is designed to be integrated into larger products through an API. It focuses on employee records, organizational assignments, contracts, attendance, leave, dependents and administrative reports.

## Scope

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

SIPER is autonomous and does not depend on a particular client application, identity provider or frontend framework. It integrates through HTTPS, JSON and versioned REST endpoints. Connect compatibility is documented in [docs/CONNECT-COMPATIBILITY.md](docs/CONNECT-COMPATIBILITY.md).

- [API plan](docs/API.md)
- [OpenAPI contract](openapi/openapi.yaml)
- [Authentication boundary](docs/AUTHENTICATION.md)
- [Scalability and evolution plan](docs/SCALABILITY.md)
- [Architecture](docs/ARCHITECTURE.md)

Connect can remain a Flutter/Dart and Firebase-based client while SIPER stays independent. A server-side gateway may validate the upstream identity and map it to a SIPER external identity. No direct database sharing or mobile administrative credential is required.

## Local development

```bash
npm install
npm run dev
```

The health endpoint is available at `GET /health`.

## License

This repository is publicly readable under the SIPER Source-Available License. Reading the source is permitted. Use, copying, modification, integration, deployment, sublicensing and redistribution require prior written authorization from the copyright holder. See [LICENSE](./LICENSE).

This is not an open-source license.

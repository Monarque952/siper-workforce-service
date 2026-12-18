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
- independent authentication boundary for later integration.

## Local development

```bash
npm install
npm run dev
```

The health endpoint is available at `GET /health`.

## License

This repository is publicly readable under the SIPER Source-Available License. Reading the source is permitted. Use, copying, modification, integration, deployment, sublicensing and redistribution require prior written authorization from the copyright holder. See [LICENSE](./LICENSE).

This is not an open-source license.

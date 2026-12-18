# Integration contract for Monarque Auth

## Integration target

Monarque Auth is the independent identity and authentication service for the Monarque ecosystem. It is designed around Keycloak for IAM and a NestJS/TypeScript control plane with OIDC/OAuth contracts.

SIPER must integrate through Monarque Auth contracts and must not access any other product database directly.

## Two deployment modes

### Standalone mode

SIPER can be deployed independently with its own PostgreSQL database, authentication adapter, organization records and local administration.

### Monarque Auth mode

Monarque Auth remains authoritative for global identity, credentials, factors, sessions, OAuth/OIDC clients and global access policies. SIPER remains authoritative for employee records, contracts, attendance, leave, dependents and HR reports.

```text
SIPER integration adapter
        |
        | HTTPS + JSON + bearer token
        v
SIPER API
        |
        v
SIPER database
```

## Request and identity boundary

The SIPER integration adapter validates the OIDC/OAuth assertion issued by Monarque Auth. It resolves the immutable global identity into a SIPER principal and applies HR-specific authorization.

The mobile or web client must not call privileged SIPER endpoints directly with administrative credentials.

## Identifier mapping

SIPER stores external references using `provider`, `subject`, `organizationId`, optional `establishmentId` and `employeeId`. The Monarque Auth subject is never treated as an employee number or phone number. Revoking an external identity must not automatically delete the HR record.

## Authorization, events and compatibility

Monarque Auth authenticates the principal and exposes global scopes. SIPER still checks HR-specific authorization on every request. Sensitive data requires explicit HR scopes.

SIPER must support idempotent identity-link events, correlation IDs, causation IDs, schema versions and durable receipts. Product-specific organizations and memberships remain outside Monarque Auth and are managed by SIPER in this first integration.

## Compatibility checklist

- Node.js 24 and TypeScript strict compatibility;
- OIDC/OAuth 2.0 with Authorization Code + PKCE for human clients;
- client credentials for service-to-service calls;
- NestJS-compatible HTTP behavior;
- PostgreSQL and Prisma-compatible persistence;
- REST over HTTPS;
- JSON payloads with stable field names;
- `/api/v1` version prefix;
- cursor or bounded pagination for collections;
- idempotency keys for retried writes;
- correlation IDs for support and audit;
- explicit scopes for sensitive resources;
- organization and establishment scope;
- no phone-number identity matching;
- no direct database sharing;
- synthetic fixtures for integration tests;
- contract tests generated from the OpenAPI document.

# Integration contract for Monarque Connect

## Verified host architecture

Monarque Connect is a modular API-first backend built with Node.js 24, TypeScript, NestJS, PostgreSQL 17 and Prisma 7. Its architecture already defines organizations, establishments, memberships, roles, permissions, entitlements, audit records, versioned domain events and a transactional outbox.

SIPER must integrate through contracts and must not access the Monarque Connect database directly.

## Two deployment modes

### Standalone mode

SIPER can be deployed independently with its own PostgreSQL database, authentication adapter, organization records and local administration.

### Monarque Connect mode

Monarque Connect remains authoritative for identity, organization and establishment scope, memberships, roles, permissions, module activation and entitlements. SIPER remains authoritative for employee records, contracts, attendance, leave, dependents and HR reports.

```text
Monarque Connect backend
        |
        | HTTPS + JSON + bearer token
        v
SIPER API
        |
        v
SIPER database
```

## Request and identity boundary

The Connect backend calls SIPER over HTTPS using the versioned REST API. The request carries a normalized principal and the resolved organization scope. SIPER verifies the signed assertion and applies its own resource-level authorization.

The mobile or web client must not call privileged SIPER endpoints directly with administrative credentials.

## Identifier mapping

SIPER stores external references using `provider`, `subject`, `organizationId`, optional `establishmentId` and `employeeId`. The Connect user identifier is never treated as an employee number or phone number. Revoking an external identity must not automatically delete the HR record.

## Authorization, events and compatibility

Connect decides whether the HR module is available to an organization. SIPER still checks normalized scopes on every request. Sensitive data requires explicit scopes.

Integration events should use Connect's versioned event and outbox conventions. SIPER must support idempotent consumption and publication, correlation IDs, causation IDs, schema versions and durable receipts.

## Compatibility checklist

- Node.js 24 and TypeScript strict compatibility;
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

# Integration contract for Monarque Auth

## Integration target and status

Monarque Auth is the independent identity and authentication service for the Monarque ecosystem. Its SIPER-first design uses Keycloak for standard OIDC/OAuth and a NestJS/TypeScript control plane. The contract below follows the approved Monarque Auth G1 SIPER baseline; it is not evidence that Auth is implemented or qualified. SIPER's real integration must wait for Monarque Auth G6 qualification. Development before then uses local/CI synthetic identities and data.

SIPER integrates through HTTPS contracts and never accesses another product's database directly.

## Ownership boundary

Monarque Auth owns global accounts, credentials, factors, sessions, OAuth/OIDC clients, identity subjects and global suspension. SIPER owns employees, contracts, attendance, absences, leave, dependents, organizations, establishments, memberships and HR permissions.

### Standalone mode

SIPER may run independently with its own PostgreSQL database, configured identity adapter, organizations and local administration. It applies the same normalized-principal and local authorization rules as integrated mode.

### Monarque Auth mode

```text
SIPER client or backend
        |
        | HTTPS + OAuth access token
        v
SIPER API -- validates issuer, signature, audience and token claims
        |
        +-- resolves (issuer, subject) to SIPER-owned membership and permissions
        v
SIPER database
```

## Human and service access

- Human interactive clients use Authorization Code + PKCE S256 with Monarque Auth.
- SIPER accepts an Auth-issued access token for the configured issuer and the `siper-api` audience with `siper:access`.
- Backend-to-backend clients use OAuth `client_credentials` and a dedicated confidential client. SIPER accepts the `siper:service` scope for `siper-api`; this token has no human subject or HR permission.
- SIPER validates issuer, signature, audience, expiry, not-before, token type and permitted algorithm. ID tokens are not API access tokens.
- The client must not call privileged SIPER endpoints with embedded administrative credentials. Client secrets remain server-side and outside source control.

## Identity and organization mapping

The durable external identity key is the exact `(issuer, subject)` pair. SIPER must never identify or link a person by email, username, phone number or employee number. An Auth subject is not itself an employee.

Organization, establishment, membership and HR permission context comes from SIPER's own records, not from Auth token claims. A tenant header may select a context but cannot grant it: SIPER checks that the principal or service has active membership and permission for every operation. A principal may be a SIPER operator who is not an employee, so identity linkage and employee association must remain separate; any employee association is explicit and authorized.

Global Auth suspension and local SIPER access suspension have separate effects. Revoking an external identity or membership must not delete the employee record. SIPER remains responsible for current membership checks and for defining the residual access window of already-issued short-lived JWTs.

## Authorization, events and compatibility

Monarque Auth authenticates global identities and grants the broad SIPER application access. SIPER authorizes each HR operation against its current membership, establishment scope, role and permission data. Sensitive contract and dependent data require explicit local permission and field selection.

Any future identity-link event integration must be idempotent and carry correlation/causation identifiers and a schema version. It must not replace SIPER's local authorization check or trigger automatic employee deletion.

## Compatibility checklist

- Node.js 24 and TypeScript strict compatibility;
- OIDC/OAuth 2.0 with Authorization Code + PKCE S256 for human clients;
- OAuth `client_credentials` for service-to-service access;
- exact issuer, `siper-api` audience and `siper:access` or `siper:service` scopes;
- pairwise external identity mapping by `(issuer, subject)` only;
- no organization, establishment or HR permission inferred from Auth claims;
- local membership and establishment authorization on every request;
- operators can exist without an employee record;
- NestJS-compatible HTTP behavior;
- PostgreSQL and Prisma-compatible persistence;
- REST over HTTPS and JSON payloads with stable field names;
- `/api/v1` version prefix;
- bounded or cursor pagination;
- idempotency keys for retried writes;
- correlation IDs for support and audit;
- no direct database sharing;
- synthetic fixtures for pre-G6 development and qualification;
- contract checks generated from the OpenAPI document.

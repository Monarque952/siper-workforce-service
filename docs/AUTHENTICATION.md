# Authentication and authorization boundary

## Design goal

SIPER must not duplicate Monarque Auth's global identity, credential or session system. Authentication adapters produce a small normalized principal. SIPER resolves that principal against its own memberships and applies HR permissions locally.

The Monarque Auth contract described here is the SIPER-first design baseline. SIPER integration and real-user use remain gated on Monarque Auth's qualification; local and CI work must use synthetic identities and data.

## Normalized principal

The token establishes identity and the broad SIPER application grant. It does not carry an employee record, organization membership, establishment membership or HR role. After token validation, SIPER uses:

- `issuer` and `subject` (`iss` + `sub`) as the external identity key;
- `audience` to ensure the access token is intended for the SIPER API;
- `scopes` and token kind to distinguish a human application grant from a service client;
- request correlation metadata for tracing and audit.

SIPER then resolves active organizations, establishments, memberships and permissions from SIPER-owned records. A request may select an organization, such as through `X-Tenant-Id`, but that value is only a selector: SIPER must verify the caller's current membership and establishment scope before every operation. Missing membership or permission is denied. A valid token alone never authorizes access to HR data.

## Monarque Auth token contract

For human access, SIPER accepts only an OAuth/OIDC **access token** issued by the configured Monarque Auth issuer, for the `siper-api` audience, with the `siper:access` scope. Human interactive clients use Authorization Code + PKCE S256. ID tokens must not be accepted as API credentials.

For backend-to-backend access, SIPER accepts a short-lived client-credentials access token for the `siper-api` audience and `siper:service` scope. A service token is not a human identity and grants no global HR access by itself; SIPER applies a local service policy and organization scope to each requested operation.

The resource server validates issuer, signature, audience, expiry, not-before, token type and permitted algorithm. It fails closed if verification material is unavailable and no trusted cached key can verify the token. It never logs raw tokens.

Monarque Auth owns global accounts, credentials, factors, sessions, OAuth/OIDC clients and global suspension. SIPER owns organizations, establishments, memberships, employee records and all HR-specific roles and permissions. SIPER does not receive or store global passwords, refresh tokens or Auth administrative secrets.

## Identity links and employee records

An external identity is keyed by the exact `(issuer, subject)` pair. Email, username, phone number and employee number are not identity keys and must not auto-link an Auth account to an employee. Revoking or suspending an identity must not delete the employee record.

A SIPER operator or service principal may need access without being an employee. The persistence model must therefore represent identity, organization membership and optional employee association as separate concepts; `ExternalIdentity.employeeId` cannot be the only representation of a SIPER principal. Employee association requires an explicit, authorized SIPER workflow.

## Current verifier profile

Configure `SIPER_ISSUER` and `SIPER_JWKS_URL` as trusted HTTPS URLs. Configure disjoint comma-separated client IDs in `SIPER_HUMAN_CLIENTS` and `SIPER_SERVICE_CLIENTS`. An empty client list disables the corresponding flow. Without any verifier configuration the public routes remain available and bearer requests to HR routes fail closed.

The initial profile expects RS256, the payload claim `typ=Bearer`, a string `scope`, an approved `azp`, a non-empty `sub`, exact issuer, the SIPER audience, `exp` and `iat`. The verifier checks `nbf` when present and caps token age at five minutes. It rejects mixed human and service grants. These parameters still need confirmation against the qualified issuer. Local access changes apply on the next request. Global revocation can take until token expiry. There is no online session check in this release.

Register an ExternalIdentity with the exact issuer, subject and kind. The trusted `npm run db:provision` command bootstraps the first organization/membership without exposing a public bootstrap route. After that, the `POST /api/v1/memberships` and `PATCH /api/v1/memberships/:id` endpoints let an organization-wide `hr:admin` member create, scope, update or revoke a local Membership with explicit permission strings and either specific EstablishmentGrant rows or `allEstablishments`. The default membership is inactive with no access. Revoking a membership does not delete the global identity or employee record. Persistent invitations and Auth account provisioning remain separate.

## Recommended HR permissions

- `hr:organization:read` / `hr:organization:write`
- `hr:employees:read` / `hr:employees:write`
- `hr:contracts:read` / `hr:contracts:write`
- `hr:attendance:read` / `hr:attendance:write`
- `hr:leave:read` / `hr:leave:write`
- `hr:dependents:read` / `hr:dependents:write`
- `hr:reports:read`
- `hr:admin`

These are SIPER-owned permissions, not assumptions about claims emitted by Monarque Auth. Sensitive dependent and contract fields must be selected and authorized explicitly; broad employee-list responses must not include them. Dependent routes require their dedicated permission and establishment scope.

## Standalone mode

Standalone mode may use a configured OIDC provider or local identity adapter, but the adapter must produce the same normalized principal and pass through the same SIPER membership and authorization checks. It must not create a second authorization path that bypasses local organization scope.

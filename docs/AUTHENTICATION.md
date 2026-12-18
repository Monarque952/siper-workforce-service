# Authentication and authorization boundary

## Design goal

SIPER is autonomous but must not duplicate Monarque Auth's global identity and credential system when integrated. Authentication is implemented through an adapter boundary; business modules consume a normalized principal.

## Normalized principal

Every authenticated request is reduced to:

- `subject`: stable identity from the issuer;
- `issuer`: token issuer;
- `organizationId`: organization scope;
- `establishmentIds`: permitted establishment scope;
- `scopes`: permitted capabilities;
- `roles`: optional role claims;
- `correlationId` and `causationId`.

The application must authorize the normalized principal for every resource. A valid token alone is not permission to read all HR data.

## Recommended scopes

- `hr:employees:read`
- `hr:employees:write`
- `hr:contracts:read`
- `hr:attendance:read`
- `hr:attendance:write`
- `hr:leave:read`
- `hr:leave:write`
- `hr:dependents:read`
- `hr:dependents:write`
- `hr:reports:read`
- `hr:admin`

Sensitive dependent and contract data must never be returned by a broad employee-list endpoint.

## Monarque Auth mode

In Monarque Auth mode, SIPER validates OIDC/OAuth tokens or receives a short-lived service assertion from an approved backend adapter. SIPER does not receive or store global passwords, refresh tokens or administrative secrets.

Monarque Auth remains responsible for global identity, credentials, factors and sessions. SIPER owns HR-specific organizations, memberships, roles and permissions for its own domain in the first integration.

## Standalone mode

In standalone mode, SIPER may use a configured OIDC/JWT provider or a local identity adapter. This adapter must produce the same normalized principal used by integrated mode.

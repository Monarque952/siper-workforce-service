# Authentication and authorization boundary

## Design goal

SIPER is autonomous but must not duplicate Monarque Connect's identity and permission system when integrated. Authentication is implemented through an adapter boundary; business modules consume a normalized principal.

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

## Integrated mode

In Monarque Connect mode, the Connect backend or an approved gateway validates the Connect session or service assertion. SIPER does not receive or store Connect passwords, refresh tokens or administrative secrets.

Connect remains responsible for memberships, roles, permissions and module entitlements. SIPER applies additional HR-specific authorization for sensitive resources.

## Standalone mode

In standalone mode, SIPER may use a configured OIDC/JWT provider or a local identity adapter. This adapter must produce the same normalized principal used by integrated mode.

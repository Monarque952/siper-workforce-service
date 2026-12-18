# Authentication and authorization boundary

## Design goal

SIPER is autonomous: it must be deployable without Connect, Firebase or a specific identity provider. Authentication is configured at the deployment boundary; business modules consume a normalized principal.

## Normalized principal

Every authenticated request is reduced to:

- `subject`: stable identity from the issuer;
- `issuer`: token issuer;
- `tenantId`: organization scope;
- `scopes`: permitted capabilities;
- `roles`: optional role claims;
- `correlationId`: request trace identifier.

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

## Firebase compatibility

Firebase is an optional upstream identity provider, not a SIPER runtime dependency. A gateway or server-side adapter may validate a Firebase ID token, map its `uid` to a SIPER external identity and issue a normalized service assertion.

Do not put Firebase admin credentials in a mobile application or in the SIPER repository.

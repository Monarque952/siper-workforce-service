# SIPER authentication

SIPER owns its complete authentication boundary. Accounts, password hashes, sessions and revocation state are stored in the SIPER PostgreSQL database. No external identity provider, JWKS endpoint, OAuth client or shared authentication database is required.

## Login

`POST /api/v1/auth/login`

```json
{"email":"admin@example.com","password":"a-password-of-at-least-12-characters"}
```

The response contains an opaque bearer token and its expiration time. The token is never stored in plaintext; only its SHA-256 hash is persisted in `AuthSession`. Use it on business requests with `Authorization: Bearer <token>` and `X-Tenant-Id: <organization-uuid>`.

`POST /api/v1/auth/logout` revokes the current session immediately.

`GET /api/v1/auth/me` returns the current account. An administrator with `hr:admin` and organization-wide access can create another account and its membership with `POST /api/v1/auth/accounts`, using an `Idempotency-Key`.

Administrators can list accounts, update account identity/activity, reset a password, list sessions and revoke an individual session within their organization. Session tokens are never returned by these administrative endpoints.

`POST /api/v1/auth/password` changes the current password and revokes every session. `POST /api/v1/auth/sessions/revoke-all` revokes every current session without changing the password.

`SERVICE` accounts use the same opaque local sessions and administrative membership controls as human accounts; they are not OAuth clients and do not receive a client secret or a token with broader authority. Use a dedicated account per integration, grant only the required permissions, rotate its password through the admin reset endpoint, and revoke its sessions when the integration is retired. The read-only legacy identity inventory is documented in [AUTH_MIGRATION.md](AUTH_MIGRATION.md).

## Passwords and sessions

Passwords are hashed with Node.js `scrypt` using a random salt. Passwords are never logged or stored in clear text. Sessions expire after twelve hours and are checked against the account's active state and the local identity's active state on every request.

Authentication events (successful and failed login, logout, password changes/resets, account updates and session revocation) are retained in the append-only `AuthAuditEvent` table without passwords or bearer tokens.

Login is protected by both a global request limit and a per-account lockout: five consecutive invalid passwords temporarily lock the account for fifteen minutes. A successful login or an administrator password reset clears the lockout. Disabling an account also revokes all of its active sessions.

## Authorization

Authentication identifies a local SIPER account. Authorization remains organization-local: an active membership, the requested permission and the establishment scope are all required. Deactivating an account, identity or membership blocks access without deleting employee data.

## Bootstrap

Create the first local account and organization membership with the trusted provisioning command documented in [BOOTSTRAP.md](BOOTSTRAP.md). Passwords must be supplied through a secret-safe operator channel and must not be committed to source control.

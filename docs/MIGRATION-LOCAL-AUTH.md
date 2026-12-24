# Migration to local SIPER authentication

The local-auth migration adds `LocalAccount` and `AuthSession`, then links new local accounts to the existing organization-membership authorization model.

Existing rows in `ExternalIdentity` are intentionally not assigned a password or automatically linked to an account. They came from the former external identity contract and cannot be safely converted without an operator-approved account mapping. After deploying the migration:

1. Back up PostgreSQL.
2. Create each local account with `npm run db:provision` or the administrator account endpoint.
3. Create or re-create its organization membership using the local account email.
4. Verify login, tenant isolation and membership scopes.
5. Only after verification, archive any obsolete identity rows according to the organization's retention policy.

The migration does not contact or modify any external authentication service.

# Authentication migration audit

SIPER now owns authentication in its own PostgreSQL database. The old `ExternalIdentity` rows are intentionally not deleted automatically: an operator must review every non-`siper.local` issuer before mapping or retiring it.

Run the read-only inventory against the target database:

```bash
DATABASE_URL='postgresql://…' npm run auth:migration:audit
```

The report separates identities already linked to a `LocalAccount` from unmapped identities. For each unmapped row, decide whether to create a local account, preserve it as historical audit data, or retire it under the organization’s retention policy. Never copy password hashes or bearer tokens from another authentication system. Provision replacement accounts through `npm run db:provision` or the authenticated admin API, then verify memberships and permissions before disabling the legacy identity.

The command is deliberately read-only and safe to run repeatedly. Migration approval remains an operator decision because issuer semantics and account ownership cannot be inferred safely from a database row alone.

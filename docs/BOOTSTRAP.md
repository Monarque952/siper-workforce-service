# SIPER bootstrap

The first administrator is created by a trusted operator, not by a public self-service endpoint.

```bash
npm run db:provision -- --confirm PROVISION \
  --email admin@example.com \
  --password 'use-a-secret-password-with-12-or-more-characters' \
  --display-name 'SIPER Administrator' \
  --organization-name 'My organization' \
  --all-establishments \
  --permissions hr:admin
```

The command creates a local SIPER account when the email does not exist, creates the organization, and creates the first membership in one database transaction. It never accepts tokens or client secrets. Use a secret manager or an interactive shell rather than putting a real password in shell history.

After bootstrap, log in through `POST /api/v1/auth/login`. Memberships can then be managed through the authenticated `hr:admin` API.

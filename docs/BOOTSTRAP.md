# SIPER bootstrap and first administrator

SIPER deliberately does not expose organization creation or a public “make me admin” endpoint. Monarque Auth owns global accounts; SIPER owns organizations, memberships, establishments and HR permissions. The first local membership therefore has to be provisioned by a trusted operator or deployment job after the Auth subject is known.

## Trusted provisioning command

The repository provides `npm run db:provision`. It runs against `DATABASE_URL`, requires an explicit `--confirm PROVISION`, uses the exact `(issuer, subject)` identity key, and creates the organization plus its first membership in one transaction. It never accepts passwords, JWTs or Auth client secrets.

Create an organization-wide first administrator:

```powershell
$env:DATABASE_URL = 'postgresql://siper:siper@127.0.0.1:5432/siper'
npm run db:provision -- --confirm PROVISION `
  --organization-name 'SIPER Demo' `
  --issuer 'https://auth.example/realms/monarque' `
  --subject '<exact-auth-subject>' `
  --kind HUMAN `
  --all-establishments `
  --permissions 'hr:admin,hr:organization:read,hr:organization:write,hr:employees:read,hr:employees:write,hr:contracts:read,hr:contracts:write,hr:attendance:read,hr:attendance:write,hr:leave:read,hr:leave:write,hr:dependents:read,hr:dependents:write,hr:reports:read'
```

For an existing organization, replace `--organization-name` with `--organization-id`. For a scoped operator, omit `--all-establishments` and repeat `--establishment <uuid>` for active establishments.

After provisioning, use the normal authenticated membership API to adjust grants or revoke access. Do not commit the command, issuer configuration, tokens or secrets to source control. A real Auth integration must still pass the Monarque Auth G6 qualification and a synthetic SIPER end-to-end journey before real data is introduced.

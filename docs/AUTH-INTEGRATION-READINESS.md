# Monarque Auth integration readiness

## Current decision

SIPER is contract-ready for integration, but real integration remains blocked on Monarque Auth qualification. SIPER must continue using synthetic identities until the Auth G6 gate is explicitly passed.

## SIPER-side evidence

- `src/auth.ts` validates RS256 access tokens against the configured HTTPS issuer and JWKS, exact `siper-api` audience, `typ=Bearer`, `sub`, `azp`, `scope`, `exp`, `iat` and a five-minute maximum token age.
- Human tokens require `siper:access` and an approved human client; service tokens require `siper:service` and an approved service client. Mixed grants are rejected.
- Every business request resolves `(issuer, subject)` to an active SIPER identity and membership, then checks organization, permission and establishment scope.
- `npm run test:auth-contract` proves the positive human/service paths and rejects missing credentials, mixed grants, unapproved clients, wrong audience and ID-token type.
- The synthetic smoke journey exercises tenant isolation, establishment isolation and authorization denials.
- `GET /health` is liveness; `GET /health/ready` checks the PostgreSQL dependency and returns `503` when it is unavailable.
- Fastify applies a 120 requests/minute process-local rate limit to all routes; production multi-instance deployments must use a shared limiter at the edge or cluster level.

## Auth-side evidence still required

The following must be demonstrated by the real Monarque Auth/Keycloak environment, not inferred from SIPER's local tests:

1. OIDC discovery and JWKS are reachable over the configured HTTPS issuer.
2. Authorization Code + PKCE S256 returns a human access token with `iss`, `sub`, `aud` containing `siper-api`, `typ=Bearer`, approved `azp` and `siper:access`.
3. `client_credentials` returns a dedicated service token with `siper-api` and `siper:service`, without human HR claims.
4. Wrong client, audience, issuer, scope, redirect and PKCE requests are rejected.
5. Key rotation retains verification of valid tokens and new keys are observed by SIPER.
6. Grant revocation, identity suspension and token expiry have an observed residual access window.
7. The first SIPER organization and administrator are provisioned through the trusted workflow in [BOOTSTRAP.md](BOOTSTRAP.md).
8. A disposable end-to-end journey runs against a real Auth issuer and SIPER PostgreSQL database with synthetic data only.

The Auth control plane's own readiness is separate from SIPER readiness. A green SIPER CI run does not constitute Auth qualification or production approval.

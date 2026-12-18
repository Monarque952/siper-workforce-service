# Integration contract for Connect Contacts

## Current compatibility finding

The Connect Contacts repository is currently a pre-development specification. Its proposed baseline is Flutter/Dart for Android and iOS, Firebase Auth and Firestore for the hosted layer, and an isolated Rust contact-reconciliation core. It does not currently define a production API or a shared database contract.

SIPER therefore remains independent of all of those implementation choices.

## Integration rule

Connect consumes SIPER through HTTP APIs. SIPER must not import Flutter, Dart, Firebase SDKs, Firestore SDKs, Rust code or Connect source files.

```text
Connect mobile/admin client
        |
        | HTTPS + JSON + bearer token
        v
SIPER API
        |
        v
SIPER database
```

## Authentication modes

SIPER supports two planned deployment modes:

1. **Standalone mode** — SIPER validates tokens from its configured OIDC issuer and audience.
2. **Trusted gateway mode** — an integration gateway validates the upstream identity and forwards a short-lived, signed service assertion to SIPER.

The first integration with Connect should use a gateway or backend function. A Firebase client must never call privileged SIPER endpoints with administrative credentials.

The Connect Firebase UID is an external subject identifier only. It must be stored in a dedicated identity mapping, not used as a phone number, employee number or database primary key.

## Identity mapping

Minimum mapping fields:

- `provider`: for example `firebase`;
- `subject`: the verified upstream UID;
- `tenantId`: the organization scope;
- `entityType`: `employee` or another supported entity;
- `entityId`: SIPER's internal entity identifier;
- `createdAt` and `updatedAt`.

The mapping must be unique for a provider, subject and tenant. Removing a mapping must not delete the HR record automatically.

## Data minimization

Connect should request only the fields needed for its approved feature. It must not receive contracts, attendance, leave details or family data unless a separate authorization scope explicitly permits it.

Public or directory-facing Connect profiles must never be treated as HR records. An employee record can be linked to a professional profile, but the two domains remain separate.

## Compatibility checklist

- REST over HTTPS;
- JSON payloads with stable field names;
- `/api/v1` version prefix;
- cursor or bounded pagination for collections;
- idempotency keys for retried writes;
- correlation IDs for support and audit;
- explicit scopes for sensitive resources;
- no phone-number identity matching;
- no direct database sharing;
- synthetic fixtures for integration tests;
- contract tests generated from the OpenAPI document.

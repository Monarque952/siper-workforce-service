# Scalability and evolution plan

## Initial deployment

- one SIPER API instance;
- one PostgreSQL database;
- one API process and one separate outbox/webhook worker process;
- stateless HTTP requests;
- Docker Compose for local development;
- migrations managed separately from application startup.

This is enough for the academic prototype and keeps operations understandable.

## Growth path

1. Extend the initial migration and indexes as modules grow. Add API contract tests.
2. Add horizontal API replicas behind a reverse proxy.
3. Add a managed PostgreSQL deployment with backups and connection pooling.
4. Move report generation to asynchronous jobs when reports become expensive.
5. Scale the PostgreSQL-leased worker horizontally when webhook volume requires it; row leases and stale-lock recovery prevent duplicate claims.
6. Add an optional read model for dashboards without changing the transactional model.

## Stable boundaries

- domain modules do not import HTTP framework code;
- repositories hide persistence details;
- local account mappings keep authentication inside SIPER;
- API DTOs are versioned separately from database models;
- sensitive data is selected explicitly, never serialized by default;
- events are additive and backward-compatible.

## Tenant and integration readiness

Every business record should be scoped to a tenant or organization before production use. External references belong in an identity/reference table, not in a field that assumes one client. This permits SIPER to serve a standalone installation, Connect and future products without rewriting the domain model.

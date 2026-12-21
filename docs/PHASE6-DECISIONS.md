# Phase 6 implementation decisions

These are the defaults selected to continue implementation without inventing external provider contracts. They can be replaced per deployment through configuration and adapters.

## Jurisdiction and payroll

- Initial jurisdiction: `CD` (Democratic Republic of the Congo).
- Default payroll currency: `CDF`; `USD` remains explicitly selectable per organization or operation.
- SIPER records payroll preparation, approval, bank/company settlement references and reconciliation status.
- SIPER never initiates a bank transfer, mobile-money payment or cash payment.
- The bank or each company’s existing payment process remains the system of execution.
- Tax and social-security formulas remain behind a validated ruleset gate. The DGI identifies IPR/IERE as employer-declared and remitted obligations, while the CNSS requires monthly contribution declarations; no rate or formula is hard-coded without a validated legal ruleset.

## VPS defaults

- PostgreSQL remains the system of record.
- The outbox/webhook worker uses PostgreSQL row leases (`FOR UPDATE SKIP LOCKED` plus a five-minute stale-lock recovery) so multiple VPS instances can run safely without a second queue dependency. Redis-compatible coordination remains available for future rate limiting and higher-throughput workloads.
- An S3-compatible object store is the storage abstraction; the VPS may host MinIO when no managed object store is selected.
- Object uploads require metadata, SHA-256 and content type; malware scanning is an asynchronous deployment policy.
- SMTP is the default notification adapter; provider credentials remain deployment secrets.
- CSV is the default bulk exchange format and ICS is the default calendar exchange format.
- Webhook signing keys are referenced through a secret-manager key reference, never stored as plaintext in SIPER rows.
- Docker Compose on the existing VPS is the default deployment shape until a different operations decision is approved.

## Implemented worker boundary

- `npm run worker` runs the continuous outbox/webhook worker.
- `npm run worker:once` runs one deterministic tick for deployments and CI.
- Outbox events are claimed transactionally, expanded to active subscriptions, signed with a runtime-injected secret, retried with exponential backoff and recorded as delivered or exhausted.
- The worker does not initiate bank transfers and does not calculate RDC payroll taxes.

## Explicit non-goals

The Phase 6 control plane does not initiate bank payments, delete legally protected data, or calculate RDC payroll taxes. Object storage, malware scanning, SMTP and payroll rules remain provider/policy gates.

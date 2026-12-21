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
- Redis-compatible shared storage is the default queue/rate-limit coordination layer for multi-instance workers.
- An S3-compatible object store is the storage abstraction; the VPS may host MinIO when no managed object store is selected.
- Object uploads require metadata, SHA-256 and content type; malware scanning is an asynchronous deployment policy.
- SMTP is the default notification adapter; provider credentials remain deployment secrets.
- CSV is the default bulk exchange format and ICS is the default calendar exchange format.
- Webhook signing keys are referenced through a secret-manager key reference, never stored as plaintext in SIPER rows.
- Docker Compose on the existing VPS is the default deployment shape until a different operations decision is approved.

## Explicit non-goals

The Phase 6 control plane does not pretend to execute bank payments, send external HTTP requests, delete legally protected data, or calculate RDC payroll taxes. Those actions require a selected provider, a worker deployment and a validated legal policy.

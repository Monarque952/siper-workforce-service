# SIPER progress

The percentages below use a fixed product weighting. They describe implementation progress, not production readiness. Real Monarque Auth use, real HR data and production deployment remain separate gates. The original workforce baseline remains separate from the expanded SIRH roadmap in [HR-SUITE-ROADMAP.md](HR-SUITE-ROADMAP.md).

## Current state

**Current API baseline progress: 100%**

**First API delivery: 100%**

**Expanded SIRH roadmap: approximately 70% of the functional core**

| Area | Weight | Completion | Contribution | Evidence |
|---|---:|---:|---:|---|
| Service foundation and error handling | 10% | 100% | 10% | Fastify server, public health, correlation IDs, public errors |
| Auth adapter boundary | 15% | 100% | 15% | JWT verifier, issuer/audience/client checks, local principal mapping; live Auth qualification remains an operational gate |
| Organizations and catalogs | 10% | 100% | 10% | Selected organization read/rename plus establishment, department and position lifecycle |
| Employee directory | 15% | 100% | 15% | Create, list, detail, scoped updates, profile fields, status lifecycle and idempotency |
| Membership administration | 10% | 100% | 10% | Create, list, scope, update and revoke local organization memberships |
| Contracts | 10% | 100% | 10% | Create, list, scoped access, date validation, idempotency and status updates |
| Attendance and absences | 10% | 100% | 10% | Create, list, establishment scoping, date filtering, idempotency and corrections |
| Leave requests | 5% | 100% | 5% | Create, list, date filtering, idempotency and explicit status transitions |
| Dependents | 5% | 100% | 5% | Sensitive scoped records, idempotent creation, listing and eligibility updates |
| Reports | 5% | 100% | 5% | Scoped workforce summary without sensitive dependent details |
| CI/CD and delivery controls | 5% | 100% | 5% | GitHub CI, PostgreSQL worker smoke checks, Docker image/Compose validation, runtime audit, tag artifact workflow |

The table above tracks the original SIPER API baseline. The expanded SIRH roadmap is tracked separately: recruiting, onboarding, documents, offboarding, time/leave, performance, training, expenses, workforce planning, workflow/notification core, the jurisdiction-neutral payroll foundation and the Phase 6 integration/compliance control plane are delivered incrementally; jurisdictional payroll calculation, executable bulk processing, external notification/providers and production runbooks remain to be built or gated by business decisions.

## Delivered in PR #1

- organization-scoped Prisma schema and initial migration;
- external identities separated from optional employee association;
- human and service token profiles with `siper-api` audience checks;
- local membership, permission and establishment authorization;
- bounded directory pagination and idempotent writes;
- synthetic PGlite demo with operator, reader and service fixtures;
- GitHub Actions validation on push and pull request;
- tag-triggered release artifact packaging.
- performance goals and review lifecycle with scoped feedback.
- training course catalog, sessions, capacity and enrollment lifecycle.
- organization membership administration with local revocation.
- contract creation, listing and lifecycle status updates.
- attendance creation, date filtering and corrections.
- leave creation, filtered listing and decision transitions.
- dependent creation, sensitive listing and eligibility updates.
- scoped workforce summary counts.
- organization and catalog detail/update/deactivation operations.
- employee profile, assignment and status updates.
- individual detail reads and lifecycle deletion for memberships, contracts, attendance, leave and dependents.

## Next increments

1. Select and validate the payroll jurisdiction, provider and ruleset, then implement synthetic compliance calculations.
2. Add validated bulk adapters for the remaining resource types; employee, contract and attendance CSV processing, workflow/notification in-app execution and the Phase 6 signed webhook worker are delivered.
3. Qualify the live Monarque Auth contract, choose the production object-storage/antivirus and notification providers, and complete the RDC payroll ruleset.
4. Run the trusted first-administrator bootstrap and disposable SIPER/Auth E2E journey after G6, then exercise VPS backup/restore and incident runbooks.

The delivered result is merged to `main` and validated in GitHub Actions. A reproducible VPS image and Compose topology plus an encrypted filesystem object adapter are delivered; live deployment, provider connectors (S3/antivirus, notifications, e-signature and payroll), secrets, backups, observability and incident procedures remain operational gates.

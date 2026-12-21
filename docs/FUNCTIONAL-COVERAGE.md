# SIPER functional coverage

This matrix distinguishes the initial SIPER workforce perimeter from larger HR-suite features. “Complete” means the operation is exposed, scoped, validated, documented and exercised by the synthetic smoke suite.

| Area | Supported operations | State |
|---|---|---|
| Organization | Read selected organization; rename, deactivate with organization-wide administration | Complete |
| Catalogs | List and create establishments, departments and positions; rename, activate/deactivate existing records | Complete |
| Employees | Scoped list and detail; create; update profile, assignment and status; archive and restore through lifecycle state | Complete |
| Memberships | List and detail; create idempotently; assign permissions and establishment grants; activate/revoke | Complete |
| Contracts | List, detail and create idempotently; update end date/status; reject overlapping active history; terminate without deletion | Complete |
| Attendance | Filtered list and detail; create idempotently; correct check-in/out, status and notes; logical delete | Complete |
| Leave | Filtered-overlap list and detail; reject overlapping active requests; optional holiday calendar and supporting document; create idempotently; approve, reject or cancel through explicit transitions | Complete |
| Dependents | Scoped sensitive list and detail; create idempotently; update eligibility and profile; logical delete | Complete |
| Recruiting | Requisitions, candidates and applications; idempotent creation; scoped listing/detail; lifecycle-safe archive/cancel/withdraw; validated pipeline transitions | Complete for recruiting core v1 |
| Onboarding | Employee onboarding cases and tasks; due dates; idempotent creation; explicit case/task transitions; completion blocked while tasks remain open | Complete for onboarding core v1 |
| Employee documents | Encrypted binary upload/download, SHA-256 verification, metadata, expiry dates, review/acceptance lifecycle, scoped sensitive reads and logical deletion | Complete for the local encrypted volume adapter; S3-compatible storage and antivirus scanning remain deployment gates |
| Offboarding | Employee exit cases and tasks; reasons, due dates, explicit transitions and completion blocking while tasks remain open | Complete for process core v1; access revocation automation pending |
| Time entries | Regular, overtime and telework entries; overlap prevention; draft/submitted/approved/rejected workflow; scoped corrections and logical deletion | Complete for time-entry core v1 |
| Leave administration | Leave policies and annual employee balances; allocated/carried/used counters; annual accrual runs; capped carry-over; scoped CRUD and idempotent creation | Complete for balance/accrual core v1; prorating and jurisdiction-specific acquisition rules pending |
| Holiday calendars | Organization calendars with timezone, active state and dated/recurring holidays; optional leave-day exclusion | Complete for calendar core v1 and leave integration |
| Work schedules | Weekly schedule intervals, timezone, employee assignments, effective date ranges and overlap prevention | Complete for schedule core v1; shifts, rotation and overtime rules pending |
| Overtime | Threshold rules, multipliers, approved-time summary and daily/weekly excess calculation | Complete for calculation core v1; payroll valuation and collective-agreement variants pending |
| Telework | Location policies, dated declarations, approval workflow, weekly limits and time-entry guard | Complete for telework policy/declaration core v1; geofencing and location evidence pending |
| Shifts | Reusable shift templates, dated employee assignments, lifecycle states and duplicate-date prevention | Complete for shift core v1; rotation optimization and attendance reconciliation pending |
| Performance | Employee goals with progress/lifecycle and review workflow with rating/feedback | Complete for performance core v1; calibration, 360 feedback and improvement plans pending |
| Training | Course catalog, scheduled sessions, capacity-aware enrollments, certifications and immutable renewal history with list/detail reads | Complete for training core v1; learning-provider integrations pending |
| Expenses | Expense reports, itemized amounts, receipt/accounting references, approval/rejection and reimbursement lifecycle | Complete for expense core v1; binary receipt storage and payment-provider integration pending |
| Workforce planning | Annual budgets, planned headcount, approved plans, planned position openings, succession readiness and travel requests | Complete for planning core v1; forecasting and compensation linkage pending |
| Reports | Establishment-scoped workforce summary counts | Complete |
| Cross-cutting | JWT boundary, local authorization, tenant isolation, pagination, validation, correlation IDs, idempotency, append-only mutation audit, transactional outbox, rate limiting, liveness/readiness probes, OpenAPI, migrations, CI and release packaging | Complete |
| Compensation and payroll foundation | Effective-dated compensation history, explicit payroll configuration gate, periods, immutable inputs, blocked result records, append-only corrections, payslip metadata, provider-transfer metadata and bank/company settlement register | Foundation complete; jurisdictional calculation intentionally gated |
| Integrations and compliance foundation | Encrypted CSV employee import/export with preview, row-level validation, executable worker, progress/errors, cancellation, mutation ledger and compensating rollback; webhook subscription/delivery/retry metadata, retention policy metadata, legal holds and compliance request workflows | Employees CSV execution complete; additional resource adapters, external providers and legal policy execution remain gated |
| Workflows and notifications | Versioned workflow definitions, instances, assigned tasks, approval/rejection completion, time-bounded delegations and scoped in-app notification read/dismiss lifecycle | Provider-neutral core complete; SMTP/SMS/push delivery adapters remain gated |

## Intentional boundaries

- DELETE is implemented for every mutable resource with a domain-safe lifecycle: organization/catalog deactivation, employee archiving, membership revocation, contract termination, leave cancellation, and logical deletion for attendance/dependents. Collection reads hide inactive/deleted rows; detail reads expose their lifecycle state. Deactivated establishments are removed from effective grants. Repeating a deletion returns a conflict instead of silently mutating history.
- Organization creation is a platform/bootstrap operation. A tenant-selected request cannot create its own authorization boundary; provisioning must be performed by an explicitly trusted control-plane workflow.
- Payroll calculation, calibration, 360 feedback, improvement plans, receipt storage, forecasting, rotation optimization, prorating, geofencing, biometric ingestion, remaining external bulk adapters, external notification channels, provider-backed webhooks and event publication remain gated extension modules, not silently missing CRUD operations. Employee, contract and attendance CSV bulk processing are executable, previewed, row-validated and rollback-aware.
- Production readiness remains separate from functional completeness: live Monarque Auth qualification, deployment, secrets, backups, rate limiting, observability, retention and incident procedures still require operational gates.

## Verification

The `scripts/smoke.ts` journey exercises each complete area, including cross-tenant denial, establishment filtering, idempotent replay/conflict, detail reads, profile/catalog updates, lifecycle deletion, leave overlap filtering, holiday-aware consumption, schedule assignment overlap prevention, overtime summary calculation, telework approval/limit enforcement, shift assignment lifecycle, goal completion guards, review acknowledgement, training session capacity, enrollment completion, certification renewal list/detail reads, expense itemization and approval guards, workforce plan approval and opening lifecycle, workflow delegation/task approval/notification read, invalid transition denial, payroll foundation guards, bulk job failure/cancellation, webhook retry and delivery lifecycle, legal-hold blocking and compliance request completion. GitHub CI additionally applies the PostgreSQL migrations, compiles the service, lints OpenAPI and runs the smoke journey.

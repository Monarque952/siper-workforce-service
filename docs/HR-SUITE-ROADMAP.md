# SIPER SIRH expansion roadmap

This roadmap expands the completed SIPER workforce core into a modular HR information system. It is the delivery reference for the product owner, the SIPER implementation and the Monarque Auth integration. The phases are deliberately ordered by business dependency rather than by the number of screens or endpoints.

## Baseline and scope

The current SIPER API is complete for its original workforce perimeter: organization catalogs, employees, memberships, contracts, attendance, leave requests, dependents and scoped reports. That completion remains valid, but it must not be presented as completion of the expanded SIRH.

The expanded product is composed of these bounded contexts:

1. Platform: tenant boundary, authorization, audit, events, workflows, files, notifications and asynchronous jobs.
2. Recruiting: requisitions, job offers, candidates, applications, interviews and offers of employment.
3. Employee lifecycle: onboarding, offboarding, tasks, access handover and employee documents.
4. Time and leave: calendars, schedules, shifts, timesheets, overtime, telework, policies, entitlements and holidays.
5. Compensation and payroll: compensation history, pay components, benefits, deductions, pay runs and payslips.
6. Talent: goals, reviews, feedback, performance plans, training and certifications.
7. Expenses: missions, expenses, approvals and reimbursements.
8. Workforce planning: headcount plans, budgets, open positions and succession.
9. Integrations and compliance: imports, exports, webhooks, external connectors, retention and jurisdiction-specific reporting.

SIPER remains a modular monolith initially. Each context owns its application services and public contract while sharing the same tenant, authorization, database transaction and delivery controls. Splitting into separate services is a later scaling decision, not a prerequisite for the functional work.

## Delivery phases

### Phase 0 — platform foundations (start now, Auth-independent)

Deliverables:

- append-only business audit records with actor, tenant, action, resource, outcome and correlation ID;
- transactional outbox events with retry state and delivery ownership;
- workflow primitives: definition, instance, task, assignment, due date, approval and terminal state;
- notification abstraction with in-app, email and webhook channels behind providers;
- document metadata and secure object-storage abstraction; binary content is encrypted outside normal API rows and served only through scoped, checksum-verified endpoints;
- asynchronous job records for imports, exports, notifications and long-running operations;
- shared permission catalogue and module-level authorization checks;
- common lifecycle, idempotency, pagination, optimistic-concurrency and date/time conventions;
- CI checks for migrations, OpenAPI compatibility, sensitive-log prevention and module smoke tests.

Exit criteria: all platform primitives have migrations, service-level tests, OpenAPI contracts where applicable, audit coverage and a documented failure/retry policy. No module may bypass these primitives.

### Phase 1 — recruiting and employee lifecycle

Order:

1. recruiting requisitions and job offers;
2. candidates and applications;
3. pipeline stages and interviews;
4. offer approval and acceptance;
5. onboarding templates, checklists and tasks;
6. employee document requirements and document versions;
7. offboarding checklists, departure reasons and access-handover tasks.

Core state machines:

- requisition: `DRAFT → OPEN → PAUSED → FILLED/CANCELLED`;
- application: `APPLIED → SCREENING → INTERVIEW → OFFERED → HIRED/REJECTED/WITHDRAWN`;
- onboarding/offboarding: `NOT_STARTED → IN_PROGRESS → BLOCKED → COMPLETED/CANCELLED`;
- document: `REQUESTED → UPLOADED → UNDER_REVIEW → ACCEPTED/REJECTED/EXPIRED`.

Exit criteria: a candidate can become an employee through an auditable workflow, required documents and tasks are visible, and offboarding can close access and preserve records without destructive deletion.

### Phase 2 — time, schedules and leave administration

Deliverables:

- work calendars, time zones, recurring schedules, shifts and team assignments;
- time entries, timesheets, corrections, approvals and overtime rules;
- telework declarations and location policies;
- leave policies, entitlement buckets, accruals, carry-over and holidays;
- justified absences and supporting documents;
- integration of the existing leave-request state machine with balances and policy validation.

Dependencies: Phase 0 audit/workflow and Phase 1 employee assignments. Payroll must consume approved time results rather than raw attendance mutations.

Exit criteria: an employee's payable/approved time and leave balance can be explained from immutable adjustments and policy decisions.

### Phase 3 — talent and development

Deliverables:

- goals and measurable targets;
- review cycles, evaluations and feedback visibility;
- performance plans and follow-up actions;
- training catalogue, sessions, enrolments, attendance and costs;
- certifications, expiry dates and renewal tasks.

Exit criteria: review and training histories are versioned, permissioned and auditable, with no accidental exposure of peer or manager feedback.

### Phase 4 — expenses and workforce planning

Deliverables:

- missions, travel requests, expense lines, receipts and approval chains;
- reimbursement statuses and accounting export references;
- headcount plans, approved positions, budget envelopes and scenario versions;
- succession candidates and readiness assessments.

Exit criteria: every financial or planning decision has an approver, an audit trail and a stable export/reference for downstream systems.

### Phase 5 — compensation and payroll

This phase is deliberately gated by a jurisdiction decision. Payroll rules, taxes, social contributions, payslip contents, retention periods and legal declarations cannot be safely generalized.

The implementation begins with a jurisdiction-neutral foundation. It deliberately refuses to produce a legally meaningful payroll result until a validated jurisdiction, provider and ruleset are configured.

Delivered in the neutral foundation:

- effective-dated compensation records with overlap prevention and lifecycle states;
- payroll configuration records with explicit draft/active/retired states;
- payroll periods, immutable inputs, result records, append-only corrections and payslip object metadata;
- transfer metadata primitives for future provider import/export adapters;
- explicit blocked calculation results and approval guards when no jurisdictional ruleset exists.
- RDC settlement register for bank, mobile-money or company-executed payment operations, with agent-level references and no payment initiation.

Remaining after the jurisdiction/provider decision:

- effective-dated salary and compensation history;
- bonuses, allowances, deductions and benefits;
- payroll periods, inputs, calculation results, approvals and corrections;
- payslip metadata and secure delivery;
- provider/import/export adapters and reconciliation reports.

Exit criteria: payroll is reproducible, approvals are explicit, corrections do not rewrite history, and jurisdiction-specific compliance evidence is tested with synthetic data.

### Phase 6 — integrations, reporting and compliance hardening

The first Phase 6 increment is now delivered as a provider-neutral control plane. It records every job, delivery, retry, legal hold, compliance request and RDC payroll settlement. The outbox/webhook worker is now executable, transactionally leased and CI-tested; provider-specific connectors and storage policies remain explicit deployment gates.

Delivered in the neutral foundation:

- bulk import/export jobs with explicit states, row-level errors and cancellation/rollback references;
- webhook subscriptions and replay-protected delivery metadata with retry states, attempt counters and signatures;
- retention policy metadata, legal holds and subject-access/export/anonymization/deletion request workflows;
- tenant-scoped permissions, idempotent commands, audit/outbox mutation coverage and OpenAPI contracts.

Remaining for the production integration increment:

Deliverables:

- validated bulk import/export jobs with preview, errors and rollback strategy;
- provider-specific webhook consumers and event connectors (the generic signed outbox/webhook worker is delivered);
- connectors for approved accounting, calendar, storage, e-signature and payroll providers;
- advanced workforce, compliance and operational reports;
- retention, legal hold, subject-access and deletion/anonymization workflows;
- production runbooks for backups, observability, rate limiting and incident response.

Exit criteria: every external side effect is observable, retryable and attributable; production readiness is demonstrated separately from feature completeness.

## Shared implementation contract

Every new resource must define:

- tenant and establishment scope;
- create/read/update/archive or domain-specific delete semantics;
- explicit states and allowed transitions;
- validation and cross-record invariants;
- authorization permissions and sensitive fields;
- idempotency behavior for commands;
- audit entries and domain events;
- pagination/filtering and stable public identifiers;
- OpenAPI schemas and negative tests;
- migration, seed data and CI smoke coverage.

Legal or financial records are never hard-deleted. Corrections are represented as new versions, adjustments or compensating records. Documents contain metadata in SIPER and use a replaceable encrypted object-storage provider.

## Decisions required before gated work

The following decisions are intentionally not guessed in code:

1. countries and legal jurisdictions for payroll and HR retention;
2. build-versus-provider decision for payroll and electronic signature;
3. S3-compatible object-storage provider and malware-scanning policy (the encrypted filesystem adapter is delivered for the current pilot topology);
4. supported notification channels and email provider;
5. organization timezone, workweek and holiday-calendar model;
6. retention, legal-hold and anonymization requirements;
7. accounting and calendar systems to integrate.

## Monarque Auth parallel track

All Phase 0 and the domain modules can use the existing SIPER auth adapter and synthetic principals. New module permissions remain SIPER-owned and are checked against local memberships. Real Monarque Auth qualification is a separate integration gate described in `AUTH-INTEGRATION-READINESS.md`; no business module should read Auth's database or wait for Auth implementation to begin.

## Progress reporting

Progress is reported against two baselines:

- **Workforce core:** already complete according to `FUNCTIONAL-COVERAGE.md`.
- **Expanded SIRH:** Phase 0 through Phase 6 are tracked separately; a global percentage is only published after product weights are approved.

This prevents the original 100% delivery indicator from hiding the newly approved scope.

## Current implementation status

| Phase | Status | Evidence |
|---|---|---|
| 0 — platform foundations | In progress | Audit, transactional outbox, PostgreSQL-leased worker, API rate-limit baseline, asynchronous job metadata, workflow/notification core, encrypted filesystem object adapter and reproducible API/worker VPS topology are delivered; external notification providers, shared-store limiting and remaining CI gates remain to deliver. |
| 1 — recruiting and employee lifecycle | In progress | Recruiting core v1, onboarding core v1, encrypted document content adapter and offboarding process core v1 are delivered with state transitions, authorization, idempotence, audit/outbox and smoke coverage. S3/antivirus, e-signature and access-revocation integrations remain in this phase. |
| 2 — time, schedules and leave administration | In progress | Time-entry, leave-policy/balance, holiday calendar, weekly work-schedule, shifts, overtime-calculation, telework and annual accrual/carry-over cores are delivered; annual runs are idempotent and never overwrite existing balances. Rotation optimization, geofencing, prorating and payroll valuation remain. |
| 3 — talent and development | In progress | Performance goals/reviews and training course/session/enrollment/certification cores v1 are delivered with scoped lifecycle states; calibration, 360 feedback, improvement plans and learning-provider integrations remain. |
| 4 — expenses and workforce planning | In progress | Expense report/item core v1 with receipt/accounting references, workforce budget/headcount/opening core v1, succession readiness and travel requests are delivered; forecasting and compensation linkage remain. |
| 5 — compensation and payroll | Gated | Requires jurisdiction and provider decisions. |
| 6 — integrations and compliance | In progress | Employee, contract and attendance CSV preview/import/export workers with mutation-ledger rollback, provider-neutral bulk jobs, executable signed outbox/webhook worker, workflow/notification core, retention/legal-hold metadata, compliance request workflows and encrypted filesystem storage are delivered; additional resource adapters, external connectors, S3/antivirus and production runbooks remain. |

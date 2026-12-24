# Architecture

## Boundary

SIPER is an independent workforce-management service. The future host product should consume it through HTTP APIs and should not depend on its internal database tables.

## Initial bounded contexts

- Workforce: employee identity and employment status.
- Organization: departments and positions.
- Employment: contracts and assignments.
- Time: attendance, absence and leave.
- Dependents: spouse, children and other declared dependents.
- Reporting: read-only administrative summaries.

## Expansion bounded contexts

The planned SIRH expansion is documented phase by phase in [HR-SUITE-ROADMAP.md](HR-SUITE-ROADMAP.md). The service remains a modular monolith while these contexts are introduced:

- Platform: audit, outbox events, workflows, notifications, files and asynchronous jobs.
- Recruiting: requisitions, candidates, applications, interviews and offers.
- Employee lifecycle: onboarding, offboarding, tasks and documents.
- Time and leave: calendars, schedules, shifts, timesheets, overtime, policies and entitlements.
- Compensation and payroll: effective-dated compensation and jurisdiction-specific payroll adapters.
- Talent: performance, goals, feedback, training and certifications.
- Expenses and planning: missions, reimbursements, headcount, budgets and succession.
- Integrations and compliance: imports, exports, webhooks, retention and reporting.

These contexts share the tenant boundary, local authorization, transaction and delivery controls. Authentication data is owned by SIPER and is not shared with another service.

## Integration principles

1. Keep the service independent from any client product.
2. Expose versioned endpoints under `/api/v1`.
3. Use stable public identifiers rather than database IDs in integrations.
4. Keep authentication and authorization at the service boundary.
5. Never expose sensitive family data in public list endpoints by default.

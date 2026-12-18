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

## Integration principles

1. Keep the service independent from any client product.
2. Expose versioned endpoints under `/api/v1`.
3. Use stable public identifiers rather than database IDs in integrations.
4. Keep authentication and authorization at the service boundary.
5. Never expose sensitive family data in public list endpoints by default.

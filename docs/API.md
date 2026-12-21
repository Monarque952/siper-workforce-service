# SIPER Workforce API v1

The [OpenAPI description](../openapi/openapi.yaml) covers the current endpoints. The public process heartbeat is `GET /health`; deployment readiness (including a database probe) is `GET /health/ready`. The public resource index is `GET /api/v1`.

Payroll endpoints are intentionally jurisdiction-gated. The configuration, compensation, period, input, result, correction and payslip metadata endpoints are available, but calculation remains explicitly blocked until an approved jurisdiction/provider ruleset is configured; SIPER does not invent tax or social-contribution rules.

Phase 6 control-plane endpoints cover bulk jobs, webhook subscriptions/deliveries, retention policies, legal holds and compliance requests. They persist validated state and audit metadata; the encrypted filesystem object adapter is delivered, while external workers, S3/antivirus and provider connectors remain deployment decisions and are not faked by the API.

Workflow endpoints provide tenant-scoped definitions, instances, approval tasks, time-bounded delegations and in-app notifications. A task can only be decided by its effective assignee; completion/rejection updates the instance and notifies its requester. External email, SMS and push providers are intentionally separate adapters.

Bulk jobs support encrypted CSV upload, preview and row-level validation for `employees`, followed by a queued worker import or export. Imports run in one database transaction and record every created resource. `POST /bulk-jobs/{id}/rollback` performs a compensating archive only when those records remain unchanged, marks the mutation ledger and exposes a rollback reference; invalid previews cannot be queued. Unsupported resource types fail explicitly instead of being silently accepted.

For the RDC deployment, payroll settlement endpoints record bank/company payment operations and agent-level references only; they never initiate a transfer. See [Phase 6 decisions](PHASE6-DECISIONS.md).

## Business operations

Send an OAuth bearer access token and an `X-Tenant-Id` organization UUID on every business request. SIPER looks up the active local identity, membership, permission and establishment scope before reading or writing data.

All routes are protected by a process-local rate limit of 120 requests per client IP per minute and return `429 rate_limited` when exceeded. A production multi-instance deployment must replace the default in-memory limiter store with a shared store at the edge or in the service cluster.

| Path under /api/v1 | GET | POST | PATCH | DELETE |
|---|---|---|---|---|
| /organization | Selected organization | — | Rename or activate state | Deactivate |
| /establishments | Allowed establishments | Create an establishment | — |
| /departments | Organization departments | Create a department | — |
| /positions | Organization positions | Create a position | — |
| /establishments/{id}, /departments/{id}, /positions/{id} | One record | — | Rename or activate state | Deactivate |
| /employees | Visible employees, optionally filtered by establishmentId | Create an active directory record | — |
| /employees/{id} | Visible employee detail | — | Update profile, assignment or status | Archive |
| /memberships | Organization memberships | Create a membership | — |
| /memberships/{id} | One membership | — | Update or revoke a membership | Revoke |
| /contracts | Visible employment contracts | Create a contract | — |
| /contracts/{id} | One visible contract | — | Update status or end date | Terminate |
| /attendance | Visible attendance records | Create an attendance record | — |
| /attendance/{id} | One visible attendance record | — | Correct an attendance record | Logical delete |
| /leave-requests | Visible leave requests | Create a pending leave request | — |
| /leave-requests/{id} | One visible leave request | — | Decide or cancel a request | Cancel |
| /dependents | Visible sensitive dependent records | Create a dependent record | — |
| /dependents/{id} | One visible dependent record | — | Update a dependent record | Logical delete |
| /recruiting/requisitions | Requisition page | Create a draft requisition | — |
| /recruiting/requisitions/{id} | One requisition | — | Update or transition state | Cancel |
| /recruiting/candidates | Candidate page | Create a candidate | — |
| /recruiting/candidates/{id} | One candidate | — | Update profile or state | Archive |
| /recruiting/applications | Application page | Create an application | — |
| /recruiting/applications/{id} | One application | — | Update pipeline state | Withdraw |
| /onboarding/cases | Onboarding case page | Create an onboarding case | — |
| /onboarding/cases/{id} | One onboarding case | — | Update lifecycle state | Cancel |
| /onboarding/cases/{id}/tasks | Tasks for one case | Create a task | — |
| /onboarding/tasks/{id} | One onboarding task | — | Update task or state | Cancel |
| /documents | Scoped employee document metadata | Register metadata for an externally stored file | — |
| /documents/{id} | One sensitive document metadata record | — | Update review state or metadata | Logical delete |
| /offboarding/cases | Offboarding case page | Create an offboarding case | — |
| /offboarding/cases/{id} | One offboarding case | — | Update lifecycle state | Cancel |
| /offboarding/cases/{id}/tasks | Tasks for one case | Create a task | — |
| /offboarding/tasks/{id} | One offboarding task | — | Update task or state | Cancel |
| /time-entries | Scoped time entries | Create a draft time entry | — |
| /time-entries/{id} | One time entry | — | Correct or approve workflow state | Logical delete |
| /leave-policies | Leave policies | Create a policy | — |
| /leave-policies/{id} | One leave policy | — | Update or deactivate | Deactivate |
| /leave-balances | Employee leave balances | Create a balance | — |
| /leave-balances/{id} | One leave balance | — | Adjust counters | — |
| /leave-accrual-runs | Annual leave accrual runs | Run a year/policy accrual | — | — |
| /leave-accrual-runs/{id} | One accrual run | — | — | — |
| /holiday-calendars | Organization holiday calendars | Create a calendar | — |
| /holiday-calendars/{id} | One holiday calendar | — | Rename, timezone or state | Deactivate |
| /holiday-calendars/{id}/holidays | Holidays in one calendar | Create a holiday | — |
| /holidays/{id} | One holiday | — | Correct holiday | Delete |
| /work-schedules | Weekly work schedules | Create a schedule | — | Deactivate |
| /work-schedules/{id} | One work schedule | — | Rename, timezone or state | Deactivate |
| /work-schedules/{id}/days | Weekly schedule days | Add a weekday interval | — | Delete |
| /work-schedule-days/{id} | One schedule day | — | Correct interval | Delete |
| /work-schedule-assignments | Employee schedule assignments | Assign a schedule for a date range | — | Delete |
| /work-schedule-assignments/{id} | One schedule assignment | — | Correct schedule or date range | Delete |
| /work-shifts | Reusable shift templates | Create a shift | — | Deactivate |
| /work-shifts/{id} | One shift template | — | Correct interval or state | Deactivate |
| /work-shift-assignments | Dated employee shifts | Assign a shift to a date | — | Cancel |
| /work-shift-assignments/{id} | One dated shift | — | Complete or cancel | Cancel |
| /overtime-rules | Overtime policies | Create a threshold/multiplier rule | — | Deactivate |
| /overtime-rules/{id} | One overtime policy | — | Correct thresholds or state | Deactivate |
| /time-summaries | Approved time calculation | — | — | — |
| /telework-policies | Telework location policies | Create a policy | — | Deactivate |
| /telework-policies/{id} | One telework policy | — | Correct thresholds or allowed locations | Deactivate |
| /telework-declarations | Employee telework declarations | Create a declaration | — | Reject |
| /telework-declarations/{id} | One telework declaration | — | Submit, approve or reject | Lifecycle rejection |
| /performance-goals | Employee performance goals | Create a goal | — | Cancel |
| /performance-goals/{id} | One performance goal | — | Progress or lifecycle | Cancel |
| /performance-reviews | Employee performance reviews | Create a review | — | Cancel |
| /performance-reviews/{id} | One performance review | — | Submit or acknowledge | Cancel |
| /training-courses | Training course catalog | Create a course | — | Deactivate |
| /training-courses/{id} | One training course | — | Update course | Deactivate |
| /training-sessions | Scheduled training sessions | Schedule a session | — | Cancel |
| /training-sessions/{id} | One training session | — | Schedule or lifecycle | Cancel |
| /training-enrollments | Employee training enrollments | Enroll an employee | — | Cancel |
| /training-enrollments/{id} | One training enrollment | — | Complete or cancel | Cancel |
| /training-certifications | Employee training certifications | Record a certification | — | Revoke |
| /training-certifications/{id} | One training certification | — | Update lifecycle | Revoke |
| /training-certifications/{id}/renewals | Immutable renewal history | Renew certification | — | — |
| /expense-reports | Expense reports | Create a report | — | Cancel |
| /expense-reports/{id} | One expense report | — | Submit, approve, reject or reimburse | Cancel |
| /expense-reports/{id}/items | Report line items | Add an item | — | — |
| /expense-reports/{id}/items/{itemId} | One expense item | — | Update item | Delete |
| /workforce-plans | Workforce plans | Create a plan | — | Archive |
| /workforce-plans/{id} | One workforce plan | — | Approve or archive | Archive |
| /workforce-plans/{id}/openings | Planned positions | Create an opening | — | — |
| /workforce-plans/{id}/openings/{openingId} | One planned position | — | Fill or cancel | Cancel |
| /succession-plans | Succession plans | Create a plan | — | Archive |
| /succession-plans/{id} | One succession plan | — | Update readiness | Archive |
| /travel-requests | Travel and mission requests | Create a request | — | Cancel |
| /travel-requests/{id} | One travel request | — | Submit, approve or reject | Cancel |
| /reports/workforce-summary | Scoped workforce counts | — | — |

- Catalog reads require `hr:organization:read`. Catalog creation requires `hr:organization:write` and organization-wide access. Departments and positions belong to the whole organization.
- Deactivating an establishment removes it from effective membership scope immediately. Existing grant rows remain auditable, but inactive establishments cannot be newly granted and scoped requests against them are denied.
- Employee operations require `hr:employees:read` or `hr:employees:write` respectively. New employees require an establishment within the caller's scope. Department and position are optional and must belong to the same organization. Only members with organization-wide access can see unassigned records.
- Directory results contain ID, employee number, first and last names, employment status and assignment IDs. Membership links, contacts, birth dates, contracts and dependents are excluded.
- Individual employee detail returns the explicitly selected contact and birth-date fields; list responses remain directory-safe.
- Membership administration requires `hr:admin` and organization-wide establishment access. It manages the SIPER-owned organization grant using the exact issuer and subject pair. A membership can belong to an operator without an employee record. Setting `active=false` revokes SIPER access while retaining the global identity and employee record.
- Contract reads require `hr:contracts:read`. Creation and updates require `hr:contracts:write` and access to the employee's establishment. Dates use `YYYY-MM-DD`, the end date cannot precede the start date, and directory fields are included without exposing contact or dependent data. Contract creation is idempotent.
- Bulk CSV jobs currently support `employees`, `contracts` and `attendance`. Employee imports use establishment and optional catalog IDs; contract imports use `employeeNumber,type,startDate,endDate`; attendance imports use `employeeNumber,date,status,note` with optional `checkIn` and `checkOut`. All adapters resolve only active employees in the tenant, validate row-level references and date/time rules, and record every created row for compensating rollback. Contract exports use stable contract headers; attendance exports exclude logically deleted rows. Rollback terminates unchanged imported contracts, archives unchanged imported employees and logically deletes unchanged imported attendance records; no imported legal record is hard-deleted.
- An employee cannot have overlapping non-terminated contracts. A conflicting create or update returns `409 contract_overlap`; terminated historical contracts do not block a later contract.
- Attendance reads require `hr:attendance:read`. Creation and corrections require `hr:attendance:write` and access to the employee's establishment. A record has one calendar day per employee, optional check-in and check-out timestamps, a status and a note. Check-out cannot precede check-in. Attendance creation is idempotent.
- Leave reads require `hr:leave:read`. Creation and decisions require `hr:leave:write` and access to the employee's establishment. New requests start in `PENDING`. Pending requests can be approved, rejected or cancelled. Approved requests can be cancelled. Rejected and cancelled requests are terminal. Leave creation is idempotent, dates use `YYYY-MM-DD`, and date-range filters return any request overlapping the requested period.
- A pending or approved leave cannot overlap another pending or approved leave for the same employee. Conflicting creation or approval returns `409 leave_overlap`.
- A leave request may reference a non-deleted supporting employee document through `supportingDocumentId`. The document must belong to the same employee and not be `REJECTED` or `EXPIRED`; invalid references return `422 invalid_reference`.
- Dependent reads require `hr:dependents:read`. Creation and updates require `hr:dependents:write` and access to the employee's establishment. These fields are intentionally excluded from employee directory responses. Dependent creation is idempotent and eligibility is maintained explicitly.
- The workforce summary requires `hr:reports:read`. It returns counts by employee status, active contracts, pending leave requests and eligible dependents within the caller's establishment scope. It never returns dependent names or birth dates.
- Recruiting requires `hr:recruiting:read` or `hr:recruiting:write`. Requisitions transition from `DRAFT` to `OPEN`/`CANCELLED`, `OPEN` to `PAUSED`/`FILLED`/`CANCELLED`, and `PAUSED` to `OPEN`/`CANCELLED`. Applications transition through `APPLIED`, `SCREENING`, `INTERVIEW`, `OFFERED`, `HIRED`, `REJECTED` or `WITHDRAWN`; terminal states cannot be reopened. Candidate archival and requisition/application cancellation are lifecycle operations.
- Onboarding requires `hr:onboarding:read` or `hr:onboarding:write`. Cases transition from `NOT_STARTED` to `IN_PROGRESS`/`CANCELLED`, from `IN_PROGRESS` to `BLOCKED`/`COMPLETED`/`CANCELLED`, and from `BLOCKED` to `IN_PROGRESS`/`CANCELLED`. A case cannot be completed while any task is not `COMPLETED` or `CANCELLED`. Tasks use the same explicit transition model and retain completion timestamps.
- Documents require `hr:documents:read` or `hr:documents:write`. Metadata and binary content are separate: `PUT /documents/{id}/content` encrypts bytes with the configured AES-256-GCM object key and writes them atomically to the mounted object volume; `GET` decrypts only after tenant/establishment authorization and verifies the SHA-256 checksum. Documents transition through `REQUESTED`, `UPLOADED`, `UNDER_REVIEW`, `ACCEPTED`, `REJECTED` and `EXPIRED`, with sensitive reads limited to the employee's establishment scope. S3-compatible storage and antivirus scanning remain provider/deployment gates.
- Offboarding requires `hr:offboarding:read` or `hr:offboarding:write`. Cases use the same explicit lifecycle controls as onboarding and cannot be completed while a task remains open. Completion currently closes the process record only; employee archiving and external access revocation require explicit downstream workflow integrations.
- Time entries require `hr:time:read` or `hr:time:write`. Entries support `REGULAR`, `OVERTIME` and `TELEWORK`, reject overlapping non-rejected intervals for the same employee, and transition `DRAFT → SUBMITTED → APPROVED` or `REJECTED`.
- Leave administration uses the existing `hr:leave:read/write` permissions. Policies define annual entitlement days and balances track allocated, carried and used days per employee, policy and year. Approved requests consume configured balances atomically; configured holidays can be excluded through `holidayCalendarId`. Automatic accrual and carry-over remain a later rules engine.
- Leave policies can enable annual accrual and cap carry-over. An accrual run is organization-wide, requires administration scope, is idempotent per policy/year, creates only missing balances, and records created/skipped counts. Carry-over is computed as `max(0, allocated + carried - used)` capped by the policy limit.
- When an active policy/balance exists for the request type and calendar year, approving a leave request consumes its inclusive calendar-day count atomically; approval is rejected with `leave_balance_insufficient` when the available balance is too low, and cancelling an approved request returns those days.
- A leave request may include `holidayCalendarId`; when supplied, configured holidays inside the requested interval are excluded from the consumed day count.
- Work schedules use `hr:time:read/write`. A schedule defines one interval per weekday in local minutes and employee assignments use non-overlapping effective date ranges. Schedule assignments are scoped to the caller's establishment grants.
- Overtime rules use `hr:time:read/write`. A rule defines weekly and optional daily minute thresholds plus a multiplier percentage. `GET /time-summaries` calculates approved, regular and overtime minutes for an employee/date range; explicitly marked `OVERTIME` entries and threshold excess are separated, without modifying source entries.
- Telework uses `hr:time:read/write`. Policies define allowed locations, approval requirement and a weekly day limit. Declarations follow `DRAFT → SUBMITTED → APPROVED/REJECTED`; approving beyond the weekly limit returns `409 telework_weekly_limit`. When approval is required, a `TELEWORK` time entry needs an approved declaration for the same employee and date.
- Shifts use `hr:time:read/write`. Templates define timezone and local start/end/break minutes. An employee can have at most one assignment per date; assignments transition `PLANNED → COMPLETED/CANCELLED`, and completed assignments are immutable.
- Performance uses `hr:performance:read/write`. Goals transition `DRAFT → ACTIVE → COMPLETED/CANCELLED`; completion requires `progressPercent=100`. Reviews transition `DRAFT → SUBMITTED → ACKNOWLEDGED`; acknowledged reviews are immutable and feedback remains establishment-scoped.
- Training uses `hr:training:read/write`. Courses are deactivated rather than removed. Sessions transition `PLANNED → OPEN → COMPLETED/CANCELLED`; open sessions enforce capacity. Enrollments transition `REGISTERED → COMPLETED/CANCELLED`, and completed enrollments are immutable.
- Certifications use `hr:training:read/write`. A certification transitions `ACTIVE/EXPIRED → ACTIVE/EXPIRED/REVOKED`; revocation is terminal. Renewals are idempotent, reactivate the certification and remain immutable as an auditable history.
- Expenses use `hr:expenses:read/write`. Reports require at least one item before submission and transition `DRAFT → SUBMITTED → APPROVED → REIMBURSED`; rejection can return a report to draft, while approved/reimbursed reports are immutable.
- Workforce planning uses `hr:planning:read/write`. A plan transitions `DRAFT → APPROVED → ARCHIVED`; approved plans are immutable. Openings transition `OPEN → FILLED/CANCELLED` and are scoped to their plan.
- Succession uses `hr:planning:read/write`. Plans link an active employee role to an optional successor with `READY`, `DEVELOPING` or `AT_RISK` readiness; archived plans are immutable.
- Travel requests use `hr:planning:read/write`. Requests transition `DRAFT → SUBMITTED → APPROVED/REJECTED`; date ranges and estimated amounts are validated and approved requests are immutable.
- List operations return `items` and `nextCursor`. Keep the same filters and pass the last cursor as `cursor` until it is null. Default page size is 25, maximum 100.
- POST requires JSON and an `Idempotency-Key` of 1–128 letters, digits, dots, underscores, colons or hyphens. Each membership and collection has a separate key space. Replaying the same normalized input returns the original ID and 201. Changing the payload returns 409. The receipt and business row commit together. Receipts currently persist without automatic expiry.
- Authentication failures return 401. Insufficient rights return 403. An invisible employee ID returns 404. Invalid request fields return 400, duplicates return 409 and invalid assignment references return 422. Use the response header `X-Correlation-Id` to trace a request.
- PATCH requests require at least one mutable field; an empty object is rejected with 400.

DELETE is lifecycle-aware rather than a blind physical delete. Organizations and catalogs are deactivated, employees are archived as `INACTIVE`, memberships are revoked, contracts are terminated, leave requests are cancelled, and attendance/dependent records receive a logical deletion timestamp. Active collection reads exclude deactivated/archived/logically deleted records while detail reads retain the state for auditability. Organization creation/provisioning is a platform bootstrap concern and is not exposed through a tenant-selected business route.

## Synthetic walkthrough in PowerShell

Start `npm run dev:demo` and open another terminal in the repository. The following commands read the most recent local session, create a synthetic employee and fetch the resulting record.

```powershell
$sessionFile = Get-ChildItem .siper-demo/session-*.json |
  Sort-Object LastWriteTime -Descending | Select-Object -First 1
$demo = Get-Content -Raw -LiteralPath $sessionFile.FullName | ConvertFrom-Json
$headers = @{
  Authorization = "Bearer $($demo.operator)"
  "X-Tenant-Id" = $demo.organizationId
  "Idempotency-Key" = [guid]::NewGuid().ToString()
}
$body = @{
  employeeNumber = "DEMO-003"
  firstName = "Demo"
  lastName = "Exemple"
  establishmentId = $demo.south
  departmentId = $demo.departmentId
  positionId = $demo.positionId
} | ConvertTo-Json
$url = "$($demo.url)/api/v1/employees"
$created = Invoke-RestMethod -Method Post -Uri $url -Headers $headers -ContentType 'application/json' -Body $body
Invoke-RestMethod -Uri "$url/$($created.id)" -Headers $headers
```

The `operator` has read and write access across both sites. The `reader` and `service` profiles have read access only to Nord. All three lack membership in the second organization. Use the profile tokens from the session file as needed. Tokens expire after five minutes and the file refreshes every four minutes. Reload the file and headers when a token expires. The session is valid only for the current demo process.

The in-memory demo uses a single database connection. Persistent PostgreSQL concurrency, live Monarque Auth integration, account provisioning and business workflows for contracts, attendance, leave, dependents and reports remain separate delivery steps.

# Testing and regression guide

## Choose the test that can observe the failure

Run commands in a separate development checkout with the locked dependencies. The full native runner compiles into the checkout and exercises real services. Its database, evidence directory and role sessions are disposable. Use the operator's private host only for explicitly authorized operational acceptance. [Native runner](../../scripts/test-native.sh) · [Exact npm scripts](../../package.json)

| Question | Command | Evidence produced |
|---|---|---|
| Did a domain rule, file guard or recovery invariant change? | `npm test` | Node tests for normalized course identity, year rollover, calendar copy, provider/issuer identifiers, safe CSV cells, pagination, write failures and interrupted checkpoint replay. Linux exercises the exhausted-storage control. |
| Did a React component or data table change? | `npm run test:ui` | Actual React + Vitest/jsdom tests for routing, action availability, labels, identifiers, forms, admin setup, table controls and interactive states. |
| Did SQL or date handling change? | `npm run test:queries` | Native temporary cluster and migration ledger, SQL analysis and eleven transaction-rolled-back SQL suites. `npm run test:integration` uses the non-query-mode entry point. |
| Does a contested transition remain atomic? | `npm run test:concurrency` | Independent PostgreSQL sessions compete for the last seat, extension decision and certificate decision. Check exactly one downstream reservation/task, changed deadline or annual credit. |
| Will the built app enforce routing? | `npm run build && npm run test:compiled` | Fastify inject against compiled service and built frontend, unsigned protected methods, public HTML/JSON handling, private assets, OIDC denials and liveness. |
| Did an HTTP integration or browser step break? | `npm run test:native -- --from-http`; `npm run test:native -- --admin`; `npm run test:native -- --certificates-only` | Focus on HTTP, Admin, or certificate coverage respectively. Certificate-only expects compiled artifacts. Check prerequisites with `npm run test:native -- --check`. |
| Need a single general multi-role regression? | `AKUS_CORE_GREP='transferred pending application' npm run test:native -- --core-workflows` | Prepares isolated data and selects the named general case. A focused result proves only the selected scope. |
| Full assembled acceptance | `npm run verify` | Lint, unit, component, SQL, native clean install/build, five-role HTTP and browser, backup/restore, scanner, compiled routing and public DOM checks. Native host dependencies and live provider network availability apply. |

Standalone `npm run test:e2e`, `test:accounts` and `test:workflows` target the configured base URL/role states. Use the native driver for acceptance. It exports AKUS_TEST_DIR and creates role fixtures. Both Playwright configs then enable the [native reporter](../../tests/native-acceptance-reporter.ts), which fails an empty selection or skipped case. Tests retain traces on failure. Read the first failing action and HTTP response before interpreting context teardown errors.

## Test inventory

| Source under tests/ | Observable behavior |
|---|---|
| [unit](../../tests/unit) | policy.test.ts tests identity, periods, official URLs, safe export, countdowns and paging. private-file.test.ts checks cleanup on invalid bytes and exhausted storage. checkpoint.test.mjs simulates interrupted state publication. |
| [integration](../../tests/integration) SQL | academic_workflow.sql exercises quotas, repeats and participation. calendar.sql covers calendar policy. certificate_replacement.sql covers faculty and reviewer replacement around the deadline. silver_clock.sql covers the two-calendar-year subject rule. complete_workflows.sql covers the rules added by migration 030. one_acceptance.sql covers migration 031: one approval, special cases for both reviewers, notices to the other one, and every kind of case in mixed order on one connection. credit_boundaries.sql isolates partial/annual and subject decisions. employment_corrections.sql and profile_corrections.sql verify dated official changes. historical_reports.sql tests attribution and report scope. reviewer_cases.sql tests exceptional review authority. scheduler.sql checks due work and durable delivery. |
| [native-http.ts](../../tests/integration/native-http.ts) | Authenticated API with real persistence, bootstrap, official records, idempotency, rollback, cross-department denials, Principal detail/export, four import types, version conflicts, origin reservation through two transfers, storage denial and provider refresh arbitration. |
| [compiled-service.mjs](../../tests/integration/compiled-service.mjs), [scanner.ts](../../tests/integration/scanner.ts) | Public/protected delivery through the emitted server; clean and benign-detection file intake through a real scanner. Disposable signature controls establish enforcement. Separate official-signature test evidence is recorded below. |
| [concurrency](../../tests/concurrency) | setup.sql and reviews.sql prepare the contested states. The shell driver synchronizes two psql clients and tests committed outcomes. |
| [workspace.spec.tsx](../../tests/ui/workspace.spec.tsx), [screens.spec.tsx](../../tests/ui/screens.spec.tsx), [public.spec.ts](../../tests/e2e/public.spec.ts), [accounts.spec.ts](../../tests/e2e/accounts.spec.ts), [pages.spec.ts](../../tests/e2e/pages.spec.ts) | Component behavior, four public widths, unauthenticated protection, five workspaces, route inventory including populated details, axe and keyboard assertions. Role screenshots use 1440, 1024, 768 and 390 px. |
| [application.spec.ts](../../tests/workflows/application.spec.ts), [authority-deadlines.spec.ts](../../tests/workflows/authority-deadlines.spec.ts) | One approval by the DRC Head, notice to the HoD, a refused second approval, later rejection by the HoD, the DRC Head's own case, a withdrawal decided by one and corrected by the other, timely/late extensions and acting authority. |
| [institution.spec.ts](../../tests/workflows/institution.spec.ts), [admin-imports.spec.ts](../../tests/workflows/admin-imports.spec.ts), [oversight-import.spec.ts](../../tests/workflows/oversight-import.spec.ts) | Independent official provisioning, corrections and inbox delivery, prior outcomes/integrity, four template types and workbook operations, replayed imports, Principal read-only drilldown. |
| [transfer-rollover.spec.ts](../../tests/workflows/transfer-rollover.spec.ts), [rollover-fixture.ts](../../tests/workflows/rollover-fixture.ts) | Destination authority decides a pending origin seat. A separate year fixture proves buffered participation and independent new obligation. |
| [certificates.spec.ts](../../tests/workflows/certificates.spec.ts), [certificate-fixture.ts](../../tests/workflows/certificate-fixture.ts), [sessions.ts](../../tests/workflows/sessions.ts) | Isolated identities exercise one-authorized-reviewer dual/multiple recognition, 0/50/100% on distinct four-week courses, credit only to the original year, and manual rejection/reversal with consumed capacity. |

## Retained results and scope

- In `.local/final-release-0058.log` the recorded checks include 11/11 Node tests, 11/11 component tests at that revision, all eight SQL suites, 28 migrations, three concurrency scenarios, authenticated HTTP, a separate logical restore with fixture bytes, and **15 + 11 + 1 + 4 = 31** browser cases. The four batches cover public/role routes, general mutations, rollover and certificates. The same log records 155 protected-method denials for that revision and closes with public DOM/axe results. Some automated accessibility checks require human assessment.
- The later `.local/host/admin-0072-accept.log` includes **12/12** component tests and 4 + 2 browser passes. Two page templates were missed by a subsequent strict inventory until the suite visited the actual staff edit and transfer forms. `.local/host/admin-0076-final.log` (checkpoint **0078**) records **6 + 2** browser passes, 156 unsigned denials and successful HTTP/restore checks. The retained final inventory has 48 visited paths, zero without a visible record and zero reported violations. Both final Admin result manifests say passed. These runs overlap and should not be added to claim a new full-suite total.
- `.local/0055-official-scanner.log` records acceptance of the clean control, rejection of the ClamAV test PDF and removal of the rejected file. This is distinct from validating an actual faculty certificate with its issuer. All seven retained test-results last-run manifests said passed at documentation inspection. Each records the last run for its own output directory.
- [Test results](../TEST_RESULTS.md), [acceptance matrix](../TEST_MATRIX.md), [release checklist](../RELEASE_CHECKLIST.md) and [current state](17_CURRENT_STATE.md) distinguish local acceptance, genuine Admin sign-in, official data configuration and remaining human UAT. No acceptance suite was rerun for this documentation change.

- Checkpoint **0081** records the results for the workflow release of 26 December 2026. The browser workflows use port 41973 unless `AKUS_TEST_PORT` is set, so separate checkouts can run at the same time. Run `npm run build` before `--certificates-only`, which uses the compiled API.
- Checkpoint **0082** records the results for the interface redesign of 26 December 2026. Browser tests use the words on screen: decisions are radio cards chosen with `choose` and confirmations are in-page dialogs answered with `agree`, both in tests/workflows/sessions.ts. On the shared computer run the large groups one after another or with a memory limit, as described in [12](12_TECHNICAL_DEBT.md).

- Checkpoint **0086** records the results for one approval, shared special cases and the opened pages of 30 December 2026. Browser buttons on a decision are named after the chosen answer, for example **Release the seat**. For the certificate group the scanner programs must be on PATH, for example from `.local/host/bin`.
- Checkpoint **0088** adds a cut database connection to `tests/integration/native-http.ts`. A relay resets the connection while a save holds it. The check ends the test process if a connection has no error listener.

## Edge-case regression lookup

The verification column is the historical register's recorded assertion or open check. For expected outcome, T-code and current scope use the [canonical register](../EDGE_CASE_REGISTER.md) with [traceability](../REQUIREMENTS_TRACEABILITY.md). Revalidate the affected row after a rule change. A test identity cannot establish issuer authenticity or institutional sign-off.

| ID | Trigger | Recorded evidence or open check |
|---|---|---|
| EC-001 | New semester offering ID for certified same course | academic_workflow.sql submitted a later offering ID for an already certified canonical course and verified rejection. |
| EC-002 | Provider slow/unavailable | native-http.ts used a real provider with a 1 ms upstream budget, retained the last version and verified delayed retry and one scheduler completion. |
| EC-003 | Approved failure/expiry | academic_workflow.sql checks expired seat retention. |
| EC-004 | Certificate upload | Native certificate browser uploaded scanned synthetic PDFs and reviewed the checklist. Genuine issuer and holder confirmation remains external. |
| EC-005 | Mid-year transfer | transfer-rollover.spec.ts exercised the destination decision and release of the original reservation. historical_reports.sql checks attribution. |
| EC-006 | Null exam | native-http.ts observed an absent scheduled exam with a valid independent deadline. policy.test.ts checks the unavailable-date wording. |
| EC-007 | First certificate approval | Signed-in certificate browser and concurrent PostgreSQL reviewers produced one verification. academic_workflow.sql rejects a second decision. |
| EC-008 | Pending app | academic_workflow.sql checks held seat and review stage. |
| EC-009 | Exam/upload in buffer | certificates.spec.ts verified a buffered prior-year submission and unchanged progress in every other year. |
| EC-010 | Lower quota below occupancy | native-http.ts reduced capacity below occupancy, preserved reservations and verified rollback of another claim. |
| EC-011 | Joined after old year | native-http.ts verified the historical year preceding the employee’s joining date was absent from the authorized list. |
| EC-012 | HoD leave | academic_workflow.sql checks delegated scope and self-decision refusal. |
| EC-013 | Temporary no authority | reviewer_cases.sql removed the incumbent during an actual pending application. The seat and review task remained, Admin received one warning and the replacement received the case. |
| EC-014 | DRC becomes Acting HoD | authority-deadlines.spec.ts: the DRC Head approved, then rejected the same case as Acting HoD. Both roles stayed in the history. |
| EC-015 | Exempt roles | academic_workflow.sql checks the eligibility denominator. |
| EC-016 | Last-seat race | The owner host exercised two PostgreSQL processes and recorded one held seat and one open review task. |
| EC-017 | Repeated submit | native-http.ts sent two concurrent submissions with the same key and verified one hold and one transition. |
| EC-018 | Previous failed attempt | academic_workflow.sql blocked a repeat with an unresolved outcome and allowed a distinct attempt after the failed outcome was verified. |
| EC-019 | Simultaneous course import | Live provider concurrency reused one offering in native-http.ts. Separate applicant/seat contention is covered by the native SQL race. |
| EC-020 | Same cert for two AYs | credit_boundaries.sql rejected duplicate annual credit. The buffer browser case verified unchanged progress in other years. |
| EC-021 | One of two 4-week courses | certificates.spec.ts observed 0%, 50%, then 100% for two distinct four-week courses. |
| EC-022 | 4-week then 12-week | credit_boundaries.sql checks alternative duration pathways. |
| EC-023 | Timely upload reviewed late | credit_boundaries.sql checks timely replacement evidence after expiry. |
| EC-024 | Provider certificate delay | authority-deadlines.spec.ts requested and obtained a timely extension. transfer-rollover.spec.ts requested a prior-year extension citing delayed certificate issuance. |
| EC-025 | Late extension | authority-deadlines.spec.ts verified late request refusal and the timely decision through the signed-in UI. |
| EC-026 | Concurrent extension decisions | The native host recorded one successful reviewer and one deadline change under two-client contention. |
| EC-027 | Wrong AY selected when extending | transfer-rollover.spec.ts selected the new year during a request and verified the extension belongs to the old application, deadline and year. |
| EC-028 | AY ends during pending approval | reviewer_cases.sql denied final approval after expiry. In the signed-in rollover test, the HoD approved the pending case after year activation. Its original year and reservation ID persisted. |
| EC-029 | Next AY absent | scheduler.sql checks missing-year warning and authorized activation. |
| EC-030 | Teaching subject changes | credit_boundaries.sql checks ending or correcting teaching allocations. |
| EC-031 | Repeated teaching | academic_workflow.sql checks repeated teaching keeps its clock. silver_clock.sql checks a break and later reassignment. |
| EC-032 | One cert covers multiple subjects | Certificate browser mapped one approval to two subjects. credit_boundaries.sql mapped one to five. |
| EC-033 | Annual and Silver eligible | Certificate browser observed annual completion and two satisfied subject obligations on one approval. |
| EC-034 | Valid cert below 75 | credit_boundaries.sql exercises 74.99 and 75 percent. |
| EC-035 | Valid URL but ineligible course | native-http.ts imported an official non-NPTEL SWAYAM preview and verified its ineligibility. A humanities NPTEL course was eligible, and a stored ineligible one was reassessed on refresh. |
| EC-036 | Another person's cert | certificates.spec.ts submitted an unconfirmed holder check and observed HTTP 422 and pending evidence. credit_boundaries.sql denied another applicant’s file. A human must verify real holder identity. |
| EC-037 | Score sharing not fulfilled | credit_boundaries.sql asserted that the actual ISSUE assessment persists in the decision audit. |
| EC-038 | Provider metadata changes | native-http.ts observed a material provider change producing a new version, a stable retrieval producing none and a failed upstream refresh preserving the history. |
| EC-039 | Transfer pending approval | transfer-rollover.spec.ts passed the destination HoD's decision without a DRC Head there. The submission history stayed. |
| EC-040 | Separation during course | academic_workflow.sql and reviewer_cases.sql exercise separation chronology. |
| EC-041 | Rejoin | academic_workflow.sql checks a distinct rejoin period. |
| EC-042 | Official email changes | native-http.ts changed the official email, verified revocation of the old session and continued the same permanent staff and application identities. |
| EC-043 | Admin+HoD | academic_workflow.sql denied an Admin-only decision and recorded HoD authority for a dual-appointed reviewer. |
| EC-044 | Stale page | application.spec.ts: the HoD's page was open while the DRC Head approved. The HoD's second approval got a conflict and refresh message, and only one approval was recorded. |
| EC-045 | Server offline deadline | scheduler.sql exercises restartable reconciliation after a real SQL failure. |
| EC-046 | Manual certificate reversal | certificates.spec.ts reversed verified recognition, cleared annual and subject credits and retained the consumed originating seat. |
| EC-047 | Wrong uploaded cert | certificates.spec.ts uploaded a replacement, corrected the score, downloaded both versions and verified selective recognition. Faculty replaced a pending and a rejected certificate before the deadline; afterwards only the DRC could. |
| EC-048 | Change approved course URL | native-http.ts attempted to replace an approved offering during participation update, received 422 and verified the original ID remained. |
| EC-049 | Historical report after buffer | historical_reports.sql checks prior snapshots and current attribution. |
| EC-050 | Promote mid-AY | employment_corrections.sql verified retained previous duties and absence of a new exempt-year duty following promotion. |
| EC-051 | Institutional email absent roster | native-http.ts exercised the roster lookup used by the OIDC callback. An unrostered institutional address had no eligible match. Issuer authentication requires a real account. |
| EC-052 | Separated session | transfer-rollover.spec.ts verified separation invalidated the existing signed-in session and denied access to its earlier application. |
| EC-053 | Repeated CSV | oversight-import.spec.ts passed repeated Admin imports. native-http.ts exercised concurrent CSV and XLSX preview and explicit commit. |
| EC-054 | Invalid import rows | native-http.ts previewed a valid and duplicate row, checked the row-number error export, rejected commit and confirmed no partial write. Stale department edits also triggered rollback and revalidation. |
| EC-055 | Conflicting appointments | academic_workflow.sql checks overlapping HoD appointments. |
| EC-056 | Delete referenced department | calendar.sql checks protection of a referenced department. |
| EC-057 | Delete referenced subject | native-http.ts archived an assigned subject and read the original personal obligation afterward. |
| EC-058 | Malicious PDF | ClamAV 1.5.4 loaded signed daily 28202, main 63 and bytecode 339. The production intake accepted a clean PDF, rejected the publisher’s benign clam.pdf as Clamav.Test.File-6 and removed it. The designated installation must verify its own updater and socket. |
| EC-059 | Arbitrary URL | policy.test.ts checks supported provider and verification addresses. |
| EC-060 | Notification failure | employment_corrections.sql forced a real inbox-receipt write failure, verified the primary correction persisted and observed exactly one receipt after retry. |
| EC-061 | Transaction fails | native-http.ts verified a rejected submission left the application, idempotency claim and reservation consistent. scheduler.sql exercises rollback and retry. |
| EC-062 | Change URL record/year ID | native-http.ts verified five-role and cross-department access. compiled-service.mjs verified unsigned method denial. |
| EC-063 | Storage full | private-file.test.ts exhausted an isolated file write and checked cleanup. native-http.ts exercised a denied write through HTTP, Admin notification and absence of a partial submission. |
| EC-064 | Machine failure | Native logical backup and independent restore verified the ledger and private fixture bytes. Institutional recovery drill remains open. |
| EC-065 | Historical employment correction | employment_corrections.sql verified eligibility, original obligation IDs and re-evaluation after corrected employment dates. institution.spec.ts saved a sourced date correction in Chromium. |
| EC-066 | Expired delegate | academic_workflow.sql exercised a delegation ending on the current date. The former delegate lost authority and the incumbent resumed it. |
| EC-067 | Default quota changes | native-http.ts increased the default quota and verified the established offering retained its original seat limit. |
| EC-068 | Distinct courses same title | credit_boundaries.sql and native-http.ts exercised authorized canonical identity correction, historical participation, stale version refusal and Faculty denial. |
| EC-069 | Unapproved course cert | credit_boundaries.sql asserted P0422 and zero recognition when approving evidence for a pending application. |
| EC-070 | Principal unauthorized approval | oversight-import.spec.ts passed Principal read drilldown and denied the attempted official-record mutation. native-http.ts also attempted academic approval as Principal on both the ordinary and direct routes and received HTTP 403. |
| EC-071 | Joining near year end | calendar.sql exercises a June 30 joiner. |
| EC-072 | Two 8-week courses | credit_boundaries.sql exercised two eight-week courses, zero annual progress and Silver recognition. |
| EC-073 | Cert covers five subjects | credit_boundaries.sql counted five approved mappings and four remaining after one was invalidated. |
| EC-074 | Multi-credit cert invalidated | academic_workflow.sql and credit_boundaries.sql check invalidation and alternative qualifying credits. |
| EC-075 | Provider delay discovered after expiry | academic_workflow.sql checks late extension refusal. |
| EC-076 | Pending extension at expiry | academic_workflow.sql expired an undecided extension, retained the original deadline and verified the reservation stayed consumed. |
| EC-077 | Promoted before own certificate review | employment_corrections.sql refused a newly appointed HoD’s attempt to verify their own pre-promotion evidence. The departmental certificate journey independently verifies a non-self reviewer. |
| EC-078 | Promoted after missed deadline | employment_corrections.sql retained the historical zero-percent annual obligation and overdue unsatisfied Silver subject after promotion. |
| EC-079 | Transfer pending | transfer-rollover.spec.ts passed the signed-in destination review and kept the earlier history. |
| EC-080 | Destination rejects | transfer-rollover.spec.ts verified the rejected case released the same reservation and origin quota. |
| EC-081 | Multiple transfers | native-http.ts tracked the same application across two transfers, counted two department snapshots and verified one originating reservation. transfer-rollover.spec.ts then exercised the destination decision. |
| EC-082 | HoD returns to Faculty mid-AY | employment_corrections.sql ended the HoD appointment, appointed Faculty and reconciled twice. Exactly one full current-year obligation and the earlier duty remained. |
| EC-083 | Reviewer corrects after expiry | credit_boundaries.sql checks timely replacement, late and foreign files, and retained original evidence. |
| EC-084 | One mapping invalid | credit_boundaries.sql checks selective mapping invalidation. |
| EC-085 | New subject already relevant certificate | credit_boundaries.sql added a teaching allocation and recognized an older relevant certificate through authorized mapping. |
## Page inventory limits

The retained generic role manifests in `test-results/e2e/pages-*/route-inventory.json` track whether each parameterized route had a visible record to open. A passing inventory can still have these omissions. The dedicated Principal and final strict Admin inventory runs have independent receipts. Some of the same routes were exercised by mutation workflows with other fixtures; a missing fixture in this inventory is not evidence that the page itself fails.

| Role | Visited in generic inventory | Templates without a visible record in that inventory |
|---|---:|---|
| Admin | 47 | `/admin/profile-requests/:id` |
| DRC | 16 | `/drc/certificates/:id`, `/drc/certificates/:id/correction`, `/drc/extensions/:id` |
| Faculty | 40 | `/app/nptel/applications/:id/eligibility`, `/app/nptel/applications/:id/evidence-entry`, `/app/nptel/applications/:id/review-submit`, `/app/nptel/certificates/:id`, `/app/nptel/certificates/:id/history`, `/app/nptel/extensions/new/:applicationId`, `/app/nptel/extensions/:id`, `/app/nptel/prior-attempts/:id`, `/app/settings/requests/:id` |
| HoD | 29 | `/hod/certificates/:id`, `/hod/certificates/:id/correction`, `/hod/extensions/:id`, `/hod/separation-cases/:id`, `/hod/profile-requests/:id` |
| Principal | 16 | None |

The latest strict Admin receipt supersedes the generic Admin count with 48/48 visited. The dedicated Principal receipt records 16/16. For other roles, cross-reference the specific workflow before claiming that an individual dynamic page has been seen.

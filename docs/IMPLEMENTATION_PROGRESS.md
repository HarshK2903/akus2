# IMPLEMENTATION PROGRESS

0001 · Initial handoff inspected and recovery manifests established.

0002 · 2026-12-03T10:23:22.691Z · Before isolated schema migration · Verified durable registry after interruption. Created workspace manifests.

0003 · 2026-12-03T10:27:13.696Z · Institutional and academic storage · Implemented permanent staff, dated authorities, academic years, course and quota storage, versioned evidence and compliance projections. Two SQL migrations committed to an isolated PostgreSQL 16 cluster and remained readable after backend restart.

0004 · 2026-12-03T10:30:14.433Z · Transactional academic workflows · Database-level tests exercised quota, application review, extensions, first certificate verification, annual and Silver credit and reversal.

0005 · 2026-12-03T10:41:25.772Z · HTTP and interface implementation · Wrote native Fastify entry point, real Google OIDC flow, hashed sessions, CSRF checks and transaction-scoped HTTP handlers. Added browser interfaces for staff setup, academic years, course discovery, applications, reviews, extensions, evidence, compliance, reports and profile requests. Added scheduler and persisted historical report snapshots.

0006 · 2026-12-03T10:50:29.662Z · Institutional lifecycle and recovery · Added typed CSV/XLSX staging and all-or-nothing confirmation, role and delegation management, employment separation, origin history snapshots, prior outcomes, scoped evidence amendments, reporting, backup and restore commands. Wrote native two-client contention test and public Playwright/axe acceptance tests.

0007 · 2026-12-03T10:58:58.586Z · Resumed after post-checkpoint changes · Reconciled the saved 0006 state with later credit boundary tests, metadata refresh, read models and offline restore. Preserved the existing implementations. Inspected the surviving isolated scratch cluster read-only in standalone mode. It is PostgreSQL 16.15 with no AKUS ledger. No configured operational DATABASE_URL or private .env exists.

0008 · 2026-12-03T11:02:31.409Z · Reviewer queues and authority · Connected department case queues, certificate corrections, prior outcome and chronology decisions, Admin profile correction review and scoped Acting HoD navigation. Migrated historical evidence verification as a separate numbered upgrade. Added integrity suspension and resolution transactions with origin quota preservation while pending.

0009 · 2026-12-03T11:05:23.177Z · Historical reporting and Principal oversight · Added commit-time immutable aggregate snapshots, historical department attribution including separated staff, and annual and subject denominators. Implemented Principal department/faculty drilldowns, scoped applications, evidence, quotas, risks, provisioning and audit views. Departmental reviewer faculty drilldowns share the scoped report reads.

0010 · 2026-12-03T11:11:13.112Z · Faculty submission and external participation evidence · Added addressable eligibility, participation information, review/submit, evidence, quota and history pages, draft editing and withdrawal controls. Added private scanned participation PDFs, pre-submission enrollment records and owner/scoped downloads. Final approval preserves prior enrollment. Verified the React frontend with local installed packages in a temporary workspace.

0011 · 2026-12-03T17:15:36.413Z · Withdrawal review, teaching corrections and review routing · Recovered four migrations and their corresponding API and browser changes beyond checkpoint 0010. Exercised enrollment and HoD withdrawal chronology, historical teaching corrections and transition from DRC to Acting HoD. Recorded native operating instructions, scoped mutation replay, profile preferences and staff correction controls.

0012 · 2026-12-03T17:18:58.817Z · Release traceability and scheduled academic-year reconciliation · Linked institutional policy areas and §34 release gates to actual database, unit and public DOM evidence. Documented remaining installation and account-holder acceptance requirements. Added Admin authorization for future year activation, due activation and year closure, a deduplicated missing-year alert, exam reminders, durable retry backoff and job failure diagnosis.

0013 · 2026-12-03T17:21:46.163Z · Faculty records and departmental review navigation · Added addressable course, annual and Silver obligation, active participation, enrollment, certificate version and prior outcome views. Department pages now include decision history, direct HoD cases, compliance, faculty sections and quota ledger, revision history and reconciliation. Connected personal official correction detail and filtered personal certificate and extension lists to their owner.

0014 · 2026-12-03T17:25:32.067Z · Admin operations, imports and interrupted checkpoint recovery · Added Admin staff history, appointment management, period configuration, provider versions, setup readiness, notifications, on-demand reconciliation and row-error downloads. Acting HoD authority is evaluated at profile correction review; applied email corrections revoke sessions. Numbered checkpoints now persist task updates before manifest projection. Resume repairs an interrupted update and reports migration file drift.

0015 · 2026-12-03T17:27:56.773Z · Versioned private certificate corrections · Reviewers can inspect and select the private PDF underlying a correction, attach a replacement before expiry, and use previously received timely evidence after expiry. Each evidence version retains its file. A database guard enforces ownership and the original case deadline.

0016 · 2026-12-03T17:35:05.553Z · Workspace route inventory and native release verification · Reconciled the files beyond checkpoint 0015. All 168 shared, faculty, DRC, HoD, Principal, Admin and future module paths listed in master §23 resolved to page headings in component tests. Added checks for denied role, table interactions and pending form submission. Added account-holder Playwright suites and checked their discovery. Added compiled public-page accessibility checks and expanded SQL analysis to include literal table and field alternatives. The migration runner now re-inspects state after locking, and service readiness requires the full migration ledger.

0017 · 2026-12-03T17:38:14.252Z · Durable test database, reviewer context and due dates · Created a workspace-owned, unseeded native PostgreSQL verification database. The isolated runner inspects each stored digest and applies only pending migrations. Individual regression suites can resume in this directory without rebuilding the database. Application reviewers can read the applicant’s current and historical teaching obligations and certificate reviewers see the official identity, offering and completion date. Participation and compliance pages expose date differences from the institutional clock and the expiry warning.

0018 · 2026-12-03T17:41:54.754Z · Interface forms and native concurrency acceptance · Implemented React Hook Form field feedback and Tailwind CSS compilation. Added project ESLint checks. Extended the native two-client exercise to competing extension and certificate decisions. Validated the latest schedule display and read models. Prepared an additional historical evidence regression before addressing first-time uploads after a qualifying pre-separation exam.

0019 · 2026-12-03T17:46:30.397Z · Historical certificate intake and application acceptance · Implemented timely historical first submission for an actual pre-separation exam. The API checks current reviewer authority again after file scanning. Added paginated collection responses and genuine-account acceptance scripts for ordinary and direct application reviews.

0020 · 2026-12-03T17:49:50.837Z · Historical reporting and private evidence failures · Changed annual and subject compliance drilldowns to use the reporting-year department and employment interval. Added assertions for a transfer followed by separation and for the subsequent year. Added recoverable evidence service errors, cleanup of incomplete files and a deduplicated daily Admin notification for storage or scanner failure.

0021 · 2026-12-03T22:34:55.364Z · Signed-in import and oversight acceptance coverage · Recovered the completed Admin import/re-import and Principal oversight Playwright scenarios from the workspace. The tests use real institutional sessions and the dedicated acceptance database. Documented the required isolated inputs.

0022 · 2026-12-03T22:37:17.737Z · Official employee ID corrections · Implemented employee-ID correction requests and direct Admin corrections. Official decision history retains staff UUID, source, effective date, old and new values and reviewer authority.

0023 · 2026-12-03T22:40:32.858Z · Official assignment corrections and release verification · Faculty can request official department, employment and teaching corrections with the source, effective date and recorded previous information. Admin closure links the matched official change to the person and case. HoD recommendation and rejection preserve the existing authority rules. Reconciled the 85 edge cases against executed SQL, unit and component evidence and pending acceptance. The isolated application workflow tests cover five specified journeys; four tests are discoverable.

# Codebase guide

Start a request at apps/web/src/entry.tsx → main.tsx → the domain screen → ui.tsx request/useData/useAction. Follow the URL in [the API catalog](08_API_DOCUMENTATION.md) to the TS handler and into the named SQL function or table in [the database dictionary](07_DATABASE.md). Most domain code is functions and SQL rather than classes. DB functions are called by browser-visible actions, so typechecking the frontend alone cannot validate a policy change.

| Directory | Responsibility |
|---|---|
| apps/api/src | HTTP process, institutional/academic handlers, authentication, provider and private storage |
| apps/web/src | React pages, shared layout and forms |
| packages/policy/src | Deterministic helpers shared on the server/test paths |
| database/migrations | 30 ordered SQL migrations; runner-owned migration_history |
| scripts | Native operations, checkpointing and verification |
| tests | Unit, component, SQL integration, concurrency, HTTP, e2e and browser mutation suites; file index in 13 |
| docs, .agent | Binding requirements, operator instructions, traces, tests, task and checkpoint journals |
| reference | Original UI reference |
| .local, test-results, backups, private-evidence | Operator-owned execution evidence, binaries, service tools, confidential recovery and uploads; excluded from normal source distribution |

## Source and configuration by path

Symbol names link to the declaring file. Local imports indicate direct code connections and omit npm packages. API methods are expanded in 08.

- [.env.example](../../.env.example) — Variable names and documented setup defaults. Inspect runtime consumption in 09.
- [.gitignore](../../.gitignore) — Secrets, host artifacts, backups, evidence and most new docs excluded by default.
- [.node-version](../../.node-version) — Expected Node major.
- [apps/api/package.json](../../apps/api/package.json) — Workspace dependency manifest and package identity.
- [apps/api/src/academic.ts](../../apps/api/src/academic.ts) — Session and year reads, participation visibility, drafts, quota policy, review routing and deadline transitions. Symbols: `visibleApplication`, `academicRoutes`. Local imports: `./routes.ts`, `./auth.ts`.
- [apps/api/src/admin-operations.ts](../../apps/api/src/admin-operations.ts) — Institutional setup counts, audit provenance, staff teaching history and manual due-work reconciliation. Symbols: `adminOperations`. Local imports: `./auth.ts`, `./routes.ts`.
- [apps/api/src/auth.ts](../../apps/api/src/auth.ts) — Google discovery, authorization-code exchange with state, nonce and PKCE, roster binding, cookie/session lifecycle and authority checks. Symbols: `token`, `hash`, `problem`, `base`, `identity`, `requireAdmin`, `eligibleRosterMember`, `authRoutes`, `denial`. Local imports: `./database.ts`.
- [apps/api/src/backup-status.ts](../../apps/api/src/backup-status.ts) — Inspect completed backup manifests and restore receipts for the Admin operations view. Symbols: `backupStatus`.
- [apps/api/src/correction-files.ts](../../apps/api/src/correction-files.ts) — Stage and retrieve immutable private PDFs submitted during an authorized correction, including a reviewer replacement after the deadline. Symbols: `authorize`, `correctionFiles`. Local imports: `./auth.ts`, `./routes.ts`, `./database.ts`, `./participation-documents.ts`, `./private-file.ts`.
- [apps/api/src/database.ts](../../apps/api/src/database.ts) — Validated pool/TLS/search_path configuration, migration discovery/checksums and transaction cleanup. Symbols: `schema`, `connection`, `migrations`, `transaction`.
- [apps/api/src/evidence.ts](../../apps/api/src/evidence.ts) — Certificate metadata and review checklist, authenticated multipart intake, private download, verification and reversal. Symbols: `evidenceRoutes`. Local imports: `./participation-documents.ts`, `./private-file.ts`, `../../../packages/policy/src/policy.ts`, `./auth.ts`, `./database.ts`, `./routes.ts`, `./academic.ts`.
- [apps/api/src/imports.ts](../../apps/api/src/imports.ts) — CSV and single-sheet XLSX validation, archive limits, row preview, version comparison, duplicate detection, atomic commit and error export. Symbols: `inspectArchive`, `parseRows`, `applyRow`, `departmentVersion`, `obligationState`, `changes`, `validateRows`, `finishPreview`, `importRoutes`. Local imports: `../../../packages/policy/src/policy.ts`, `./auth.ts`, `./database.ts`, `./institution.ts`, `./routes.ts`.
- [apps/api/src/institution.ts](../../apps/api/src/institution.ts) — Sourced staff, catalog, calendar, teaching and departmental transfers. Reuses addStaff for roster imports. Symbols: `rosterEntry`, `addStaff`, `institutionRoutes`. Local imports: `./routes.ts`, `./auth.ts`.
- [apps/api/src/lifecycle.ts](../../apps/api/src/lifecycle.ts) — Appointments, delegations, employment, pending withdrawal, enrollment events and quota revisions. Symbols: `lifecycleRoutes`. Local imports: `./auth.ts`, `./routes.ts`, `./academic.ts`.
- [apps/api/src/notify.ts](../../apps/api/src/notify.ts) — Versioned personal preferences and actor-scoped search results. Symbols: `notificationActions`. Local imports: `./routes.ts`, `./auth.ts`.
- [apps/api/src/messages.ts](../../apps/api/src/messages.ts) — User-facing sentences for known constraint and rule failures. Read by the API error handler and imports.
- [apps/api/src/openapi.ts](../../apps/api/src/openapi.ts) — Collect onRoute registrations and publish OpenAPI 3.1 metadata. Symbols: `documentRoutes`.
- [apps/api/src/operations.ts](../../apps/api/src/operations.ts) — Durable scheduler tick, reporting/export, audit, private profile and official correction requests. Symbols: `operationsRoutes`. Local imports: `./backup-status.ts`, `./provider.ts`, `./database.ts`, `./auth.ts`, `./routes.ts`, `../../../packages/policy/src/policy.ts`.
- [apps/api/src/oversight.ts](../../apps/api/src/oversight.ts) — Department and faculty drilldowns, annual/subject metrics, quotas, applications, risk, audit and provisioning reads. Symbols: `principal`, `scope`, `oversightRoutes`. Local imports: `./auth.ts`, `./routes.ts`.
- [apps/api/src/participation-documents.ts](../../apps/api/src/participation-documents.ts) — Enrollment/exam PDF transaction and download, cleanup after uncertain commit. Symbols: `participationDocuments`, `discardUnreferenced`. Local imports: `./auth.ts`, `./database.ts`, `./academic.ts`, `./private-file.ts`, `./routes.ts`.
- [apps/api/src/private-file.ts](../../apps/api/src/private-file.ts) — Validate PDF, allocate private key, write, hash and call native scanner. Distinguish infection, scanner outage and storage failure. Symbols: `EvidenceServiceError`, `stagePdf`.
- [apps/api/src/provider.ts](../../apps/api/src/provider.ts) — Canonicalize official preview URLs, bounded fetch/retry, persist immutable versions, refresh and detect identity changes. Symbols: `eligibleProvider`, `calendar`, `fetchMetadata`, `providerRoutes`, `saveMetadata`, `refreshDueOffering`. Local imports: `./auth.ts`, `./database.ts`, `../../../packages/policy/src/policy.ts`.
- [apps/api/src/read-models.ts](../../apps/api/src/read-models.ts) — Course and quota details, tasks, teaching context, history, delivered notices and independent identity reset. Symbols: `department`, `readModels`. Local imports: `./routes.ts`, `./auth.ts`, `./academic.ts`.
- [apps/api/src/review.ts](../../apps/api/src/review.ts) — Authorized corrections, prior outcomes, integrity and separation decisions, certificate mappings and retained audit. Symbols: `certificateCase`, `reviewAuthority`, `reviewRoutes`. Local imports: `./routes.ts`, `./auth.ts`, `./academic.ts`, `../../../packages/policy/src/policy.ts`.
- [apps/api/src/routes.ts](../../apps/api/src/routes.ts) — Transactional API registrar, page envelopes, actor-scoped request replay, errors and record_event helper. Symbols: `uuid`, `reason`, `date`, `version`, `api`, `audit`. Local imports: `../../../packages/policy/src/policy.ts`, `./auth.ts`, `./database.ts`.
- [apps/api/src/server.ts](../../apps/api/src/server.ts) — Compose native Fastify service, route families, security headers, health checks, static bundle delivery and signal handling. Symbols: `buildApp`, `main`. Local imports: `./private-file.ts`, `./correction-files.ts`, `./admin-operations.ts`, `./auth.ts`, `./database.ts`, `./routes.ts`, `./academic.ts`, `./institution.ts`, `./provider.ts`, `./evidence.ts`, `./operations.ts`, `./notify.ts`, `./participation-documents.ts`, `./oversight.ts`, `./read-models.ts`, `./openapi.ts`, `./review.ts`, `./lifecycle.ts`, `./imports.ts`.
- [apps/api/tsconfig.build.json](../../apps/api/tsconfig.build.json) — API production TypeScript emission and relative workspace imports.
- [apps/web/index.html](../../apps/web/index.html) — SPA mount point, page metadata and icon reference.
- [apps/web/package.json](../../apps/web/package.json) — Workspace dependency manifest and package identity.
- [apps/web/postcss.config.mjs](../../apps/web/postcss.config.mjs) — PostCSS pipeline configuration.
- [apps/web/public/akus-mark.png](../../apps/web/public/akus-mark.png) — Build-shipped institutional browser icon.
- [apps/web/src/academic-details.tsx](../../apps/web/src/academic-details.tsx) — Teaching context, detailed compliance and academic history drilldowns. Symbols: `CourseDetail`, `PersonalObligation`, `Enrollment`, `EvidenceHistory`, `PriorOutcome`, `DepartmentHistory`, `DepartmentCompliance`, `QuotaRecord`, `TeachingContext`. Local imports: `../../../packages/policy/src/policy.ts`, `./ui.tsx`, `./participation.tsx`.
- [apps/web/src/admin-records.tsx](../../apps/web/src/admin-records.tsx) — Staff histories, appointments, service reconciliation, calendar configuration, provider history and notifications. Symbols: `StaffHistory`, `Appointment`, `ProviderRecords`, `Reconciliation`, `AdminNotifications`, `YearConfiguration`, `InstitutionSettings`. Local imports: `./ui.tsx`.
- [apps/web/src/admin-setup.tsx](../../apps/web/src/admin-setup.tsx) — Setup progress and action links based on authenticated institutional counts. Symbols: `setupSteps`, `AdminOverview`, `SetupChecklist`. Local imports: `./ui.tsx`.
- [apps/web/src/admin.tsx](../../apps/web/src/admin.tsx) — Admin route tree, grouped navigation, edit/create catalogs, transfers, records and registers. Symbols: `Catalog`, `Entry`, `RecordDetail`, `Transfer`, `System`, `AdminNavigation`, `Administration`. Local imports: `./admin-records.tsx`, `./shared.tsx`, `./cases.tsx`, `./administration-actions.tsx`, `./admin-setup.tsx`, `./ui.tsx`.
- [apps/web/src/administration-actions.tsx](../../apps/web/src/administration-actions.tsx) — Forms for imports, employment/authority changes, staff and teaching corrections. Symbols: `Imports`, `NewImport`, `ImportDetail`, `Authorities`, `Employment`, `EditStaff`, `TeachingRevision`. Local imports: `./ui.tsx`.
- [apps/web/src/application-workflow.tsx](../../apps/web/src/application-workflow.tsx) — Course-to-draft submission and scope-aware application actions, versioned decisions and participation timeline. Symbols: `Eligibility`, `ApplicationStep`, `ApplicationRecord`, `PersonalCourses`, `PriorAttempts`. Local imports: `./ui.tsx`.
- [apps/web/src/cases.tsx](../../apps/web/src/cases.tsx) — Case queues, reasoned decisions and official history for requests and reviews. Symbols: `CaseQueue`, `CaseDecision`, `CertificateCorrection`. Local imports: `./ui.tsx`.
- [apps/web/src/dashboard.tsx](../../apps/web/src/dashboard.tsx) — Role home pages: what needs attention, progress and next steps.
- [apps/web/src/format.tsx](../../apps/web/src/format.tsx) — Shared wording for dates, statuses, roles and codes. Browser tests import `when` from here.
- [apps/web/src/prefetch.ts](../../apps/web/src/prefetch.ts) — Requests the records a page will need when its link is hovered, focused or opened.
- [apps/web/src/entry.tsx](../../apps/web/src/entry.tsx) — Mount the React tree with the query client and browser router. Local imports: `./main.tsx`.
- [apps/web/src/main.tsx](../../apps/web/src/main.tsx) — Public recovery/login pages, session-aware shell, role navigation, academic year, responsive drawer and route dispatch. Symbols: `Public`, `AccountMenu`, `Breadcrumb`, `Shell`, `WorkspaceRoutes`, `Home`, `Notifications`, `Office`, `App`. Local imports: `./shared.tsx`, `./oversight.tsx`, `./ui.tsx`, `./nptel.tsx`, `./admin.tsx`, `./settings.tsx`, `./style.css`.
- [apps/web/src/nptel.tsx](../../apps/web/src/nptel.tsx) — Personal and departmental academic route tree, offerings, review queues and related lists. Symbols: `listTitle`, `List`, `FacultySummary`, `Overview`, `ImportCourse`, `Offering`, `Draft`, `Application`, `Extension`, `Upload`, `Certificate`, `Compliance`, `Quotas`, `Academic`. Local imports: `../../../packages/policy/src/policy.ts`, `./academic-details.tsx`, `./application-workflow.tsx`, `./oversight.tsx`, `./cases.tsx`, `./participation.tsx`, `./ui.tsx`, `./settings.tsx`.
- [apps/web/src/oversight.tsx](../../apps/web/src/oversight.tsx) — Principal institutional navigation, drilldowns, filterable reports and exports. Symbols: `List`, `FacultyDetails`, `Department`, `Detail`, `Principal`, `DepartmentFaculty`. Local imports: `./ui.tsx`, `./settings.tsx`.
- [apps/web/src/participation.tsx](../../apps/web/src/participation.tsx) — External evidence and certificate forms, verification, review/correction and extension controls. Symbols: `Participation`, `Mappings`, `OfferingQuota`, `ParticipationDocuments`, `Schedule`. Local imports: `../../../packages/policy/src/policy.ts`, `./ui.tsx`.
- [apps/web/src/settings.tsx](../../apps/web/src/settings.tsx) — Role-aware personal settings, official correction requests, personal skills and preferences. Symbols: `Profile`, `Requests`, `RequestDetail`, `NewRequest`, `Settings`, `Report`, `Preferences`. Local imports: `./ui.tsx`.
- [apps/web/src/shared.tsx](../../apps/web/src/shared.tsx) — Notifications, tasks, search, Google binding details, help and service operations. Symbols: `Tasks`, `NotificationDetail`, `HelpPolicies`, `IdentityLinks`, `IdentityDetail`, `Operations`, `Search`. Local imports: `./ui.tsx`.
- [apps/web/src/style.css](../../apps/web/src/style.css) — Institutional color tokens, responsive shell, form and table layout, focus, status and reduced motion.
- [apps/web/src/ui.tsx](../../apps/web/src/ui.tsx) — Shared fetch/envelopes, pagination, form feedback, pending/retry state and accessible tables. Symbols: `adminOnly`, `HttpError`, `request`, `Workspace`, `useWorkspace`, `useData`, `Message`, `Result`, `Page`, `yearPath`, `WLink`, `display`, `Details`, `Table`, `useAction`, `Form`.
- [apps/web/vite.config.ts](../../apps/web/vite.config.ts) — Web bundling, local development server and API/auth proxy.
- [eslint.config.mjs](../../eslint.config.mjs) — Repository lint rules.
- [package-lock.json](../../package-lock.json) — Pinned workspace resolution, integrity and dependency graph.
- [package.json](../../package.json) — Native scripts, Node engine, workspaces and narrow native install approval.
- [packages/policy/package.json](../../packages/policy/package.json) — Workspace dependency manifest and package identity.
- [packages/policy/src/policy.ts](../../packages/policy/src/policy.ts) — Shared title and URL normalization, certificate link, date/calendar helpers, safe CSV cells and paging. Symbols: `normalizeTitle`, `courseAddress`, `certificateAddress`, `academicYearStart`, `csvCell`, `countdown`, `pageOf`.
- [playwright.config.ts](../../playwright.config.ts) — Browser route/accessibility tests, isolated host or account-holder session states.
- [playwright.workflows.config.ts](../../playwright.workflows.config.ts) — Isolated authenticated workflows, dedicated port, database and storage guards.
- [reference/UI_REFERENCE.png](../../reference/UI_REFERENCE.png) — Original visual reference for the shell and institutional styling.
- [scripts/bootstrap.ts](../../scripts/bootstrap.ts) — Provision exactly the first authorized Admin using private JSON on stdin. Symbols: `main`. Local imports: `../apps/api/src/database.ts`.
- [scripts/check-query-syntax.mjs](../../scripts/check-query-syntax.mjs) — Inspect literal SQL in TS source and exercise eligible statements against an isolated schema. Symbols: `evaluate`, `parseChoices`.
- [scripts/check-scanner.ts](../../scripts/check-scanner.ts) — Check actual file scanning using a control PDF and approved detection control. Symbols: `main`. Local imports: `../apps/api/src/private-file.ts`.
- [scripts/checkpoint-state.mjs](../../scripts/checkpoint-state.mjs) — Recover numbered journal entries and atomically project registry, state and evidence files. Symbols: `readJson`, `write`, `appendEntry`, `project`, `recover`, `migrationFiles`, `checkpoint`.
- [scripts/checkpoint.mjs](../../scripts/checkpoint.mjs) — CLI entry for recording implementation checkpoints. Local imports: `./checkpoint-state.mjs`.
- [scripts/configure-google.mjs](../../scripts/configure-google.mjs) — Validate and install owner-supplied Google web client configuration privately. Symbols: `installClient`.
- [scripts/database.ts](../../scripts/database.ts) — Read-only inspection or serialized forward SQL application with ledger validation. Symbols: `inspectLedger`, `main`. Local imports: `../apps/api/src/database.ts`.
- [scripts/local-test-db.sh](../../scripts/local-test-db.sh) — Private workspace-owned PostgreSQL verification cluster including isolated standalone mode.
- [scripts/recovery.ts](../../scripts/recovery.ts) — Snapshot pg_dump + matching immutable evidence and manifest, restore into new database and verify bytes and ledger. Symbols: `digest`, `pgTool`, `backup`, `restore`. Local imports: `../apps/api/src/database.ts`.
- [scripts/resume.mjs](../../scripts/resume.mjs) — Summarize working tree, outstanding tasks and checkpoint status. Local imports: `./checkpoint-state.mjs`.
- [scripts/test-concurrency.sh](../../scripts/test-concurrency.sh) — Start independent PostgreSQL sessions and assert one effective reservation/decision.
- [scripts/test-native.sh](../../scripts/test-native.sh) — Assemble native browser/API/DB acceptance with throwaway cluster, controlled fixtures and cleanup.
- [scripts/test-postgres.sh](../../scripts/test-postgres.sh) — Prepare disposable PostgreSQL and run SQL suites or check-query-syntax.
- [scripts/verify-web.mjs](../../scripts/verify-web.mjs) — Verify built web output/public page structure and accessibility evidence.
- [tsconfig.json](../../tsconfig.json) — Shared strict TypeScript options and input scope.

## Common change paths

- Quota or review transition: application-workflow.tsx and nptel.tsx → academic.ts or lifecycle.ts → database/migrations/003_workflows.sql and later redefinitions. Run academic_workflow.sql, contention and the affected mutation workflow.
- Certificate intake: participation.tsx → evidence.ts → private-file.ts → immutable evidence_files. review.ts and correction-files.ts handle authorized changes. Credits flow to annual_progress and subject_progress and the Principal read models.
- Staff provisioning: admin.tsx or administration-actions.tsx → institution.ts/addStaff or imports.ts → staff_members, employment_periods, department_assignments and role_appointments. Reassess through SQL triggers and reporting views.
- Notification: transition SQL → notifications and durable work → notification_deliveries → recipient_notifications → shared.tsx. A persisted event and a delivered inbox row are distinct observations.
- Release: package.json/build → compiled API and web dist → activated user service. Use ADMIN_GUIDE and OPERATIONS_RUNBOOK for the installed host.
## Workspace entry paths

| Path family | First place to look |
|---|---|
| /, /login, /access-denied, /not-provisioned, /404 | main.tsx publicPages/Public, Shell and App; Fastify document fallback in server.ts |
| /app/home, /app/tasks, /app/notifications and /app/settings | main.tsx/WorkspaceRoutes selects the shell and role landing. shared.tsx and settings.tsx implement common views and preferences; ui.tsx/adminOnly controls the Admin-only branch. |
| /app/nptel | nptel.tsx dispatches the NPTEL workspace; application-workflow.tsx, participation.tsx, academic-details.tsx and cases.tsx handle the record-specific screens. |
| /drc, /hod, /principal | oversight.tsx and related detail/case components. Departmental queues, quotas and decisions differ from the Principal’s institution-wide read/report views. |
| /admin/overview, /admin/setup/checklist and /admin/* | admin.tsx dispatches. admin-setup.tsx uses institutional counts, admin-records.tsx resolves record pages, and administration-actions.tsx owns many forms and the four downloadable template types. |

The expected page templates live in master §23. tests/e2e/pages.spec.ts reads that inventory and follows real links to resolve dynamic records. [Tested navigation and fixture gaps](13_TESTING.md) records the observed coverage by role.

# Codebase guide

Start a request at apps/web/src/entry.tsx → app/App.tsx → app/routes.tsx → the screen in features → `useData` in lib/workspace.ts or `useAction` in components/action.tsx. Follow the URL in [the API catalog](08_API_DOCUMENTATION.md) to the TS handler and into the named SQL function or table in [the database dictionary](07_DATABASE.md). Most domain code is functions and SQL rather than classes. DB functions are called by browser-visible actions, so typechecking the frontend alone cannot validate a policy change.

| Directory | Responsibility |
|---|---|
| apps/api/src | HTTP process, institutional/academic handlers, authentication, provider and private storage |
| apps/web/src | React application: `app` is the frame and routes, `features` the screens, `components` the shared parts, `lib` data and wording, `styles` the design |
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
- [apps/web/src/entry.tsx](../../apps/web/src/entry.tsx) — Mounts React with the query client, the router and the confirmation dialog.
- [apps/web/src/lib/api.ts](../../apps/web/src/lib/api.ts) — Fetch, response envelopes, retries and the error type.
- [apps/web/src/lib/workspace.ts](../../apps/web/src/lib/workspace.ts) — Session, academic year, permissions helpers, `useData`, year-aware addresses and the unsaved-changes flag.
- [apps/web/src/lib/format.ts](../../apps/web/src/lib/format.ts) — Shared wording for dates, statuses, roles and codes. Browser tests import `when` from here.
- [apps/web/src/lib/prefetch.ts](../../apps/web/src/lib/prefetch.ts) — Requests the records a page will need when its link is hovered, focused or opened.
- [apps/web/src/lib/journey.ts](../../apps/web/src/lib/journey.ts) — The six stages of a course, the next step for its owner, and what a course length counts for.
- [apps/web/src/lib/directory.ts](../../apps/web/src/lib/directory.ts) — Places every person in a department tree (HoD, DRC Head, faculty by title), the office, no department, or left. Search and grouped choices for forms.
- [apps/web/src/components/action.tsx](../../apps/web/src/components/action.tsx) — `useAction`: one mutation with pending state, field errors, version conflicts and a saved message.
- [apps/web/src/components/Dialog.tsx](../../apps/web/src/components/Dialog.tsx) — In-page confirmation dialogs.
- [apps/web/src/components/Feedback.tsx](../../apps/web/src/components/Feedback.tsx) — Loading, error, notice and empty states.
- [apps/web/src/components/Form.tsx](../../apps/web/src/components/Form.tsx) — Fields, choice cards, field errors, focus on the first error and leave-page protection.
- [apps/web/src/components/Journey.tsx](../../apps/web/src/components/Journey.tsx) — Course progress, wizards, next-step cards and timelines.
- [apps/web/src/components/Nav.tsx](../../apps/web/src/components/Nav.tsx) — Links that keep the academic year and load ahead, counts and tabs.
- [apps/web/src/components/Page.tsx](../../apps/web/src/components/Page.tsx) — Page heading, the head of an opened record (picture, status, facts, progress, tabs), sections and two-column layout.
- [apps/web/src/components/Record.tsx](../../apps/web/src/components/Record.tsx) — Parts of an opened record: person, their own words, what AKUS worked out, named values, the decision card, links to documents, dates in order, and the button to the decision on a phone.
- [apps/web/src/components/Pick.tsx](../../apps/web/src/components/Pick.tsx) — A labeled filter above a list or in the top bar.
- [apps/web/src/components/Status.tsx](../../apps/web/src/components/Status.tsx) — Status badges, meters, rings, avatars and icons.
- [apps/web/src/components/Table.tsx](../../apps/web/src/components/Table.tsx) — Record lists: search, filters, sorting, pages, phone layout. The list view is kept when you go back.
- [apps/web/src/app/App.tsx](../../apps/web/src/app/App.tsx) — Chooses between the public pages and the signed-in workspace.
- [apps/web/src/app/Missing.tsx](../../apps/web/src/app/Missing.tsx) — Address not found, inside the workspace.
- [apps/web/src/app/Public.tsx](../../apps/web/src/app/Public.tsx) — Sign-in and recovery pages.
- [apps/web/src/app/QuickFind.tsx](../../apps/web/src/app/QuickFind.tsx) — Ctrl K search for pages, courses and people.
- [apps/web/src/app/Shell.tsx](../../apps/web/src/app/Shell.tsx) — Top bar, account menu, sidebar, phone drawer, breadcrumbs, messages and focus after navigation.
- [apps/web/src/app/Sidebar.tsx](../../apps/web/src/app/Sidebar.tsx) — Menu for the roles a person holds, with waiting counts.
- [apps/web/src/app/routes.tsx](../../apps/web/src/app/routes.tsx) — Every signed-in address and who may open it.
- [apps/web/src/app/sitemap.ts](../../apps/web/src/app/sitemap.ts) — The site map. The menu, breadcrumbs, quick find and the help page all read it.
- [apps/web/src/features/home.tsx](../../apps/web/src/features/home.tsx) — Role home pages and My tasks.
- [apps/web/src/features/metrics.tsx](../../apps/web/src/features/metrics.tsx) — Figures shown on overviews.
- [apps/web/src/features/process.tsx](../../apps/web/src/features/process.tsx) — The whole process in nine stages and who does each.
- [apps/web/src/features/help.tsx](../../apps/web/src/features/help.tsx) — How AKUS works, guides for each role, questions, and the rules.
- [apps/web/src/features/courses.tsx](../../apps/web/src/features/courses.tsx) — Find a course, course and session records, eligibility, and the three application steps.
- [apps/web/src/features/my-nptel.tsx](../../apps/web/src/features/my-nptel.tsx) — My courses, applications, active courses, certificates, extensions and past years.
- [apps/web/src/features/my-course.tsx](../../apps/web/src/features/my-course.tsx) — One course: overview, dates and exam, documents, certificate, seat and history.
- [apps/web/src/features/withdraw.tsx](../../apps/web/src/features/withdraw.tsx) — Leave a course or discard a draft.
- [apps/web/src/features/certificate-form.tsx](../../apps/web/src/features/certificate-form.tsx) — Certificate details and PDF, for upload and replacement.
- [apps/web/src/features/certificates.tsx](../../apps/web/src/features/certificates.tsx) — Certificate record, verification, subject links and correction.
- [apps/web/src/features/extensions.tsx](../../apps/web/src/features/extensions.tsx) — Request and decide more time.
- [apps/web/src/features/requirements.tsx](../../apps/web/src/features/requirements.tsx) — Annual requirement, subject Silver and prior attempts.
- [apps/web/src/features/office.tsx](../../apps/web/src/features/office.tsx) — Department office of the DRC Head and HoD: overview, queues, decisions and records.
- [apps/web/src/features/review.tsx](../../apps/web/src/features/review.tsx) — The review page of an application, for both reviewers and read-only for the Principal.
- [apps/web/src/features/by-department.tsx](../../apps/web/src/features/by-department.tsx) — Department list beside any list of people, a drop-down on phones.
- [apps/web/src/features/people.tsx](../../apps/web/src/features/people.tsx) — Faculty lists and one person's progress.
- [apps/web/src/features/seats.tsx](../../apps/web/src/features/seats.tsx) — Default seats, seats by course and the seat ledger.
- [apps/web/src/features/cases.tsx](../../apps/web/src/features/cases.tsx) — Special case queues and their decisions.
- [apps/web/src/features/next-case.tsx](../../apps/web/src/features/next-case.tsx) — Opens the next waiting case after a decision.
- [apps/web/src/features/reports.tsx](../../apps/web/src/features/reports.tsx) — Completion report and past reports.
- [apps/web/src/features/principal.tsx](../../apps/web/src/features/principal.tsx) — Institution overview, departments, risks and audit for the Principal.
- [apps/web/src/features/notices.tsx](../../apps/web/src/features/notices.tsx) — Notifications and search results.
- [apps/web/src/features/settings.tsx](../../apps/web/src/features/settings.tsx) — Profile, preferences and correction requests.
- [apps/web/src/features/admin/routes.tsx](../../apps/web/src/features/admin/routes.tsx) — Admin addresses.
- [apps/web/src/features/admin/overview.tsx](../../apps/web/src/features/admin/overview.tsx) — Administration overview and the seven-step setup guide.
- [apps/web/src/features/admin/registers.tsx](../../apps/web/src/features/admin/registers.tsx) — Departments, years, staff, subjects and teaching: lists, new entries and records.
- [apps/web/src/features/admin/directory.tsx](../../apps/web/src/features/admin/directory.tsx) — Staff directory by department, with missing appointments, search and the full list.
- [apps/web/src/features/admin/staff.tsx](../../apps/web/src/features/admin/staff.tsx) — One staff record: roles, teaching, employment, departments, Google account and changes.
- [apps/web/src/features/admin/authority.tsx](../../apps/web/src/features/admin/authority.tsx) — Role appointments and acting HoD.
- [apps/web/src/features/admin/imports.tsx](../../apps/web/src/features/admin/imports.tsx) — Upload, check and save official files.
- [apps/web/src/features/admin/system.tsx](../../apps/web/src/features/admin/system.tsx) — System health, scheduled work, course records, audit history and institution settings.
- [apps/web/src/styles](../../apps/web/src/styles/index.css) — `tokens`, `base`, `shell`, `components`, `records`, `pages`, `record` and `public`, loaded in that order by `index.css`. Colors and sizes are defined once in [tokens.css](../../apps/web/src/styles/tokens.css).
- [apps/web/src/fonts](../../apps/web/src/fonts/OFL.txt) — Inter, served by AKUS itself, with its open font license.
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

- Quota or review transition: features/courses.tsx, features/office.tsx and features/seats.tsx → academic.ts or lifecycle.ts → database/migrations/003_workflows.sql and later redefinitions. Run academic_workflow.sql, contention and the affected mutation workflow.
- Certificate intake: features/certificate-form.tsx and features/certificates.tsx → evidence.ts → private-file.ts → immutable evidence_files. review.ts and correction-files.ts handle authorized changes. Credits flow to annual_progress and subject_progress and the Principal read models.
- Staff provisioning: features/admin/registers.tsx, staff.tsx or imports.tsx → institution.ts/addStaff or imports.ts → staff_members, employment_periods, department_assignments and role_appointments. Reassess through SQL triggers and reporting views.
- Notification: transition SQL → notifications and durable work → notification_deliveries → recipient_notifications → features/notices.tsx. A persisted event and a delivered inbox row are distinct observations.
- A page, its menu entry, its breadcrumb and its line in Help: app/sitemap.ts and app/routes.tsx. Add both, or the page has no place in the menu.
- Wording of the process, stages or role guides: lib/journey.ts, features/process.tsx and features/help.tsx.
- Release: package.json/build → compiled API and web dist → activated user service. Use ADMIN_GUIDE and OPERATIONS_RUNBOOK for the installed host.
## Workspace entry paths

| Path family | First place to look |
|---|---|
| /, /login, /access-denied, /not-provisioned, /404 | app/Public.tsx and app/App.tsx; Fastify document fallback in server.ts |
| /app/home, /app/tasks, /app/notifications, /app/settings and /app/help | features/home.tsx, notices.tsx, settings.tsx and help.tsx. lib/workspace.ts/adminOnly identifies an Admin without a personal workspace. |
| /app/nptel | features/my-nptel.tsx, courses.tsx, my-course.tsx, certificates.tsx, extensions.tsx and requirements.tsx. |
| /drc, /hod, /principal | features/office.tsx serves both department roles, with seats.tsx, cases.tsx, people.tsx and reports.tsx. features/principal.tsx is read-only across the institution. |
| /admin/overview, /admin/setup/checklist and /admin/* | features/admin/routes.tsx dispatches to overview, registers, staff, authority, imports and system. |

The expected page templates live in master §23. tests/e2e/pages.spec.ts reads that inventory and follows real links to resolve dynamic records. [Tested navigation and fixture gaps](13_TESTING.md) records the observed coverage by role.

# REQUIREMENTS TRACEABILITY

T00 | Durable recovery | §1, §3

T01 | Native runtime and workspaces | §2, §7

T02 | PostgreSQL and migrations | §2, §8, §25

T03 | Institutional records | §5, §6, §8, §10, §11, §20

T04 | Identity and sessions | §6, §9, §27

T05 | Administrative workflows | §10, §20, §21, §23

T06 | Application shell | §22, §23

T07 | Course registry and quotas | §12, §13, §14

T08 | Applications and authority | §15, §20, §25

T09 | Participation and deadlines | §16, §17

T10 | Certificate evidence | §18, §27

T11 | Compliance | §11, §19

T12 | Reports and oversight | §24

T13 | Recovery and scheduled work | §26, §32

T14 | Security and concurrency | §25, §27, §28, §30

T15 | Interface acceptance | §22, §23, §29, §30

T16 | Release verification | §30, §32, §33, §34

## Release engineering traceability

The API names below have the `/api/v1` prefix except health, OpenAPI and Google redirect routes. Migration numbers identify the immutable SQL files under `database/migrations`. API and UI source basenames are under `apps/api/src` and `apps/web/src`. The EC register links each case to its implementation area here. An entry point identifies where to inspect or reproduce the behavior. Executed coverage is recorded separately.

| Task | Implementation and migrations | API and user entry point | Evidence and remaining gate |
|---|---|---|---|
| T01 | server.ts, database.ts, apps/api/tsconfig.build.json, Vite configuration, root lockfile | /health/live, /health/ready, /openapi.json, /login | Native clean install, production assembly and readiness passed. The root lockfile pins runtime and test packages. |
| T02 | scripts/database.ts, scripts/local-test-db.sh, migrations 001–028 | /health/ready, /admin/operations/status, /admin/operations | 28 isolated digests match disk, including the original 25. Logical and cold restore passed. Operational target requires rotated credentials. |
| T03 | institution.ts, lifecycle.ts, features/admin/registers.tsx, features/admin/staff.tsx, features/admin/imports.tsx, 001, 005–008, 015, 021–022, 024 | /staff, /staff/{id}/employment, /staff/{id}/transfers, /teaching-assignments, /admin/staff, /admin/teaching-assignments | Admin browser provisioning and a sourced employment correction passed. SQL verified employment, teaching and compliance reassessment. Official records needed for UAT. |
| T04 | auth.ts, notify.ts, scripts/bootstrap.ts, app/App.tsx, app/Shell.tsx, features/notices.tsx, 001, 007 | /auth/google/start, /auth/session, /admin/identity-links, /login | Five-role scope, session revocation on separation/email correction and roster eligibility passed. Genuine issuer login, rebind and institutional account acceptance remain external. |
| T05 | imports.ts, institution.ts, operations.ts, features/settings.tsx, features/admin/staff.tsx, features/admin/imports.tsx, features/cases.tsx, 005, 015, 021–022, 027–028 | /imports/{id}/commit, /profile-change-requests/{id}/decision, /admin/imports/new, /app/settings/requests | CSV/XLSX, all four import kinds, stale rollback and revalidation, batch lifecycle, recipient notifications and profile corrections have HTTP, SQL and browser coverage. |
| T06 | app/App.tsx, app/Shell.tsx, components/, styles/, academic.ts, 001 | /me/academic-years, /app/home and shared workspace header | Five role landing pages passed at four widths. Native Chromium tested keyboard drawer focus, academic-year navigation and structural axe checks. Human accessibility UAT remains. |
| T07 | provider.ts, academic.ts, read-models.ts, features/my-nptel.tsx, features/courses.tsx, 002–003, 008, 016, 023 | /courses/import-url, /offerings/{id}/refresh, /departments/{id}/quota-policy, /app/nptel/explore/import, /hod/quotas | Native provider concurrency, two live provider formats, metadata version stability and failure, identity correction, independent quota policies, held seats and last-seat race passed. |
| T08 | academic.ts, lifecycle.ts, review.ts, features/office.tsx, features/my-nptel.tsx, features/courses.tsx, features/review.tsx, features/cases.tsx, 003, 006–010, 013–014, 016, 030–031 | /applications/{id}/submit, /applications/{id}/decisions, /drc/applications, /hod/applications | One approval by either reviewer with notice to the other, direct decisions, transfer, Acting HoD, manual rejection, quota accounting and stale actions passed. SQL verified expiry and vacancy. |
| T09 | academic.ts, lifecycle.ts, participation-documents.ts, features/my-course.tsx, features/certificates.tsx, features/extensions.tsx, features/my-nptel.tsx, features/courses.tsx, 003–004, 012–013, 016–017 | /applications/{id}/extensions, /extensions/{id}/decision, /app/nptel/extensions, /app/nptel/active-courses | Timely decision, late refusal, historical wrong-year request and no automatic extension passed. The scanner-backed Faculty workflow submitted enrollment, exam-registration and actual-exam PDFs and read the private bytes and persisted participation dates back. Genuine external evidence remains institutional. |
| T10 | evidence.ts, private-file.ts, correction-files.ts, review.ts, features/cases.tsx, 004, 009–010, 012, 018–019 | /applications/{id}/certificates, /certificates/{id}/verify, /certificates/{id}/correct, /drc/certificates, /hod/certificates | Scanned synthetic PDF, concurrent first decision, version history and correction passed. Genuine document, issuer, current signatures and real reviewer remain institutional. |
| T11 | academic.ts, oversight.ts, features/my-course.tsx, features/certificates.tsx, features/extensions.tsx, features/requirements.tsx, 002–004, 009, 015, 020 | /me/compliance/annual, /me/compliance/subjects, /certificates/{id}/subject-mappings, /app/nptel/compliance | SQL and Chromium verified strict annual and Silver rules, multi-mapping, reversal, prior year buffers, promotion and retained obligations. See EC register. |
| T12 | oversight.ts, operations.ts, read-models.ts, features/principal.tsx, features/people.tsx, features/reports.tsx, features/settings.tsx, 008, 011, 020 | /oversight/faculty/{id}, /reports/exports, /reports/subject-compliance, /principal/departments, /principal/reports/history | Principal drilldowns, scoped export, snapshots and historical attribution passed. Official report reconciliation remains institutional. |
| T13 | operations.ts, private-file.ts, scripts/recovery.ts, features/admin/system.tsx, 005, 011, 017, 025–026, 028 | /admin/operations/work-items, /admin/operations/reconcile, /admin/operations/jobs | Cold and logical restores, evidence digests and restart passed. SQL and live provider tests verified durable retry. Installation recovery/signature provisioning remain. |
| T14 | auth.ts, routes.ts, evidence.ts, private-file.ts, scripts/test-concurrency.sh, tests/concurrency, 003–004, 007, 010, 014, 016–019 | protected API, reviewers' application and certificate screens | 155 compiled protected methods, authorized and denied five-role operations, two-client contention, idempotency, storage failure and stale browser decision passed. Full lockfile audit recorded. |
| T15 | app/App.tsx, app/Shell.tsx, components/, role workspaces, tests/ui, tests/e2e, tests/workflows | All §23 UI routes and the corresponding role APIs | Public pages and all five signed-in roles passed four widths and axe. Authenticated inventory also loads available detail records. See individual mutation coverage in TEST_MATRIX. |
| T16 | scripts/test-native.sh, tests/integration/native-http.ts, tests/integration/compiled-service.mjs, release checklist | Built same-origin frontend/API and readiness | Assembled native frontend, API and PostgreSQL exercised role workflows, backup and transactions. Isolated opaque sessions and synthetic PDFs leave institutional OIDC, issuer and UAT gates open. |

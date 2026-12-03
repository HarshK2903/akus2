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

## Evidence and remaining verification

| Requirements | Implementation entry points | Executed evidence | Next verification |
|---|---|---|---|
| ID, staff, teaching, calendar | institution.ts, auth.ts, lifecycle.ts, migrations 001, 006, 007, 015 | calendar, academic_workflow and credit_boundaries SQL | Official imports and Google sign-in |
| CR, QT | provider.ts, academic.ts, policy.ts, migrations 002, 003, 016 | URL/title unit cases, sequential seat acquisition, retention and repeat conflicts | Live provider and two-client database |
| AP | application-workflow.tsx, cases.tsx, migrations 003, 010, 012, 013, 016 | academic_workflow and reviewer_cases SQL | Authenticated cross-department application and withdrawal |
| DL, AY | participation.tsx, migration 004, completion_deadlines and annual_progress | calendar, academic_workflow and credit_boundaries SQL | Buffer and rollover in real sessions |
| CF, SL | evidence.ts, private-file.ts, migrations 004, 009, 015 | private-file unit checks, credit_boundaries, reviewer_cases | Real PDF, scanner, official URL and authorized correction |
| Department and Principal oversight | oversight.ts, oversight.tsx, operations.ts, migrations 011 and 020 | historical_reports SQL | Authenticated report drilldowns, CSV reconciliation |
| Operations and recovery | scripts/database.ts, scripts/recovery.ts, scripts/test-postgres.sh | Isolated cold restore and migration ledger | Logical dump with private files, independent restore, full service restart |
| UX and security | apps/web/src, auth.ts, routes.ts, migrations 007, 010, 014 | Frontend build, compiled public routes, selected SQL scope checks | Every authenticated route, session, keyboard and user journey |

SQL suite names refer to files in `tests/integration`. A database assertion records evidence only for the condition it exercises. The release gates in RELEASE_CHECKLIST.md identify checks that still require the assembled application.

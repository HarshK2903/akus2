# Known issues and external dependencies

The approved installation is open for Admin setup. Wider institutional acceptance is pending. [Release decision](RELEASE_CHECKLIST.md) · [Native operator instructions](OPERATIONS_RUNBOOK.md#first-institutional-startup)

| Area | Current state | Outstanding action |
|---|---|---|
| Live PostgreSQL | TLS 1.3, PostgreSQL 17.2, 31/31 matching migration checksums and zero pending. | Preserve the pre-migration backup and its documented provider-extension restore dependency. |
| Institutional identity | The account holder confirmed the correct name and System Administrator designation. Read-only checks confirmed the existing Google binding, recorded login, effective Admin appointment and active session. | Verify sign-out and re-entry, denial cases and the other authorized account holders during institutional UAT. |
| Institutional records | Native provisioning, import, roles, quotas, teaching and compliance passed with disposable records. | Enter official department, faculty, appointment, allocation and calendar records and actual HoD quotas. |
| Private evidence | Approved host's user-service scanner and scheduled signature updater are active. Private evidence and backup directories are restricted to the operator. | Have the actual holder and reviewer complete a genuine issuer-backed case. Keep the operator's user manager available during service hours. |
| Backup and recovery | Live AKUS schema dump restored to isolated PostgreSQL 17.12 with all 28 checksums. The initial installation held zero evidence files. | Include new evidence and privately held operational credentials in the institution’s ongoing recovery arrangements. |
| Institutional UAT | All five roles and 14 master journeys have native automated coverage. | Real account holders reconcile outcomes and reports, including accessible use in their supported browsers, and record their acceptance. |

The release at checkpoint 0086 is live since 30 December 2026. See [current state](project-context/17_CURRENT_STATE.md).

**Open: a dropped database connection can stop the service.** On 30 December 2026 at 12:30 IST, before that release was installed, the connection to the online database was reset while a transaction held it. `apps/api/src/database.ts` and `apps/api/src/participation-documents.ts` take a connection from the pool without an `error` listener, so Node ended the process. systemd started it again after ten seconds. The installed release has the same code. PostgreSQL discards the interrupted transaction. The correction and a test that resets a connection in use await the owner's request.

The earlier deployment journal recorded two unmatched GETs without their paths. The current build serves the four tested Admin and Home document entry points by GET and HEAD and serves its browser icon. The exact URLs of those historical 404s cannot be reconstructed from the retained journal.

The AKUS user service, scanner daemon and signature timer are enabled. User lingering is disabled and the workspace volume is mounted under /media. Sign in as the operator and mount the volume before starting the services. A cold boot was not performed.

# Known issues and external dependencies

The final native acceptance run has zero outstanding test failures or skips. The approved installation is in setup. [Release decision](RELEASE_CHECKLIST.md) · [Native operator instructions](OPERATIONS_RUNBOOK.md#first-institutional-startup)

| Area | Current state | Outstanding action |
|---|---|---|
| Live PostgreSQL | Rotated connection inspected successfully over TLS 1.3. Server 17.2, AKUS schema absent, 28 pending migrations. | Owner is arranging the pre-migration recovery reference. Apply the verified forward plan and compare the live ledger. |
| Institutional identity | The account holder has yet to configure the Google web client and supply the authorized initial Admin record privately. | Bootstrap the genuine identity and verify actual sign-in, binding, domain and roster denial, and logout. |
| Institutional records | Native provisioning, import, roles, quotas, teaching and compliance passed with disposable records. | Enter official institutions' department, faculty, appointment, allocation and calendar records and actual HoD quotas. |
| Private evidence | Approved host's user-service scanner and scheduled signature updater are active. Private evidence and backup directories are restricted to the operator. | Have the actual holder and reviewer complete a genuine issuer-backed case. Keep the operator's user manager available during service hours. |
| Backup and recovery | Native logical and cold restores passed in isolation. Compatible pg_dump and pg_restore 17.12 are available on this host. | Back up the migrated installation and restore to a separate authorized target. |
| Institutional UAT | All five roles and 14 master journeys have native automated coverage. | Real account holders reconcile outcomes and reports, including accessible use in their supported browsers, and record their acceptance. |

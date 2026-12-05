# Known issues and external dependencies

The final native acceptance run has zero outstanding test failures or skips. The approved installation is in setup. [Release decision](RELEASE_CHECKLIST.md) · [Native operator instructions](OPERATIONS_RUNBOOK.md#first-institutional-startup)

| Area | Current state | Outstanding action |
|---|---|---|
| Live PostgreSQL | TLS 1.3, PostgreSQL 17.2, 28/28 matching migration checksums and zero pending. | Preserve the pre-migration backup and its documented provider-extension restore dependency. |
| Institutional identity | The real web client is configured. The live service returned the Google authorization redirect for the registered loopback callback. The authorized first Admin was provisioned and has an effective appointment. The account-holder callback and session binding are pending. | Verify actual sign-in, binding, domain and roster denial, and logout. |
| Institutional records | Native provisioning, import, roles, quotas, teaching and compliance passed with disposable records. | Enter official department, faculty, appointment, allocation and calendar records and actual HoD quotas. |
| Private evidence | Approved host's user-service scanner and scheduled signature updater are active. Private evidence and backup directories are restricted to the operator. | Have the actual holder and reviewer complete a genuine issuer-backed case. Keep the operator's user manager available during service hours. |
| Backup and recovery | Live AKUS schema dump restored to isolated PostgreSQL 17.12 with all 28 checksums. The initial installation held zero evidence files. | Include new evidence and privately held operational credentials in the institution’s ongoing recovery arrangements. |
| Institutional UAT | All five roles and 14 master journeys have native automated coverage. | Real account holders reconcile outcomes and reports, including accessible use in their supported browsers, and record their acceptance. |

The AKUS user service, scanner daemon and signature timer are enabled. User lingering is disabled and the workspace volume is mounted under /media. Sign in as the operator and mount the volume before starting the services. A cold boot was not performed.

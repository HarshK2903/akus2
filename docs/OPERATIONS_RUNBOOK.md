# Native operations

For the approved installation, start at [First institutional startup](#first-institutional-startup).

[Day-to-day Admin and operator guide](ADMIN_GUIDE.md)

## Configuration and startup

Use Node 24 LTS, npm, PostgreSQL server/client utilities and a private evidence directory outside the served web root. The runtime defaults to 127.0.0.1 port 3000. The build produces apps/web/dist and Fastify serves its files on the same origin. npm start runs the TypeScript backend natively with Node 24. npm run dev watches backend source. For Vite development run npm run dev:web separately and configure APP_BASE_URL and GOOGLE_REDIRECT_URI with the same browser-facing development origin. The Vite proxy forwards API and OAuth requests to port 3000.

Supply secrets in the service environment or a private untracked .env file. Keep write access to the service account, evidence directory, backups and raw imports restricted. Provide DATABASE_URL, DATABASE_SCHEMA, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI and APP_BASE_URL. Use the rotated credential held by the owner. Session tokens are random opaque values and only their hashes are stored by the service. External database connections validate the TLS peer and server name. An HTTPS reverse proxy is needed for LAN use. Set COOKIE_SECURE=true when serving HTTPS.

Start clamd using the native operating-system service, maintain its signatures and give the service account access to its local socket. A scanner failure stops evidence acceptance. A full disk or permissions error must be corrected before retrying. The DB commit references an immutable private storage key. If cleanup cannot establish the commit outcome, retain the file and reconcile the storage key against evidence_files before removing it.

## Database preflight and migration

Use a direct PostgreSQL endpoint for migrations. npm run db:check and npm run db:status open a read-only transaction, show the server version, inventory visible user namespaces and compare the AKUS ledger with the ordered SHA-256 migration digests. Check namespace ownership, extension privileges and backup recovery before applying a pending migration. Existing AKUS namespaces with an unrecognized ledger require inspection. The runner uses a migration lock and one transaction for DDL and ledger updates.

For a new database, capture the provider recovery point or take an approved native backup of existing data. Run npm run db:migrate and then npm run db:status. A complete ledger has no pending files or digest differences. An interrupted connection calls for another read-only inspection. Preserve the connection error, stored ledger, file digests and checkpoint. Separate migration and runtime database credentials where available. The service requires read/write access to AKUS operational tables. Restrict schema creation and object ownership to the migration role.

## Google and first authorized staff member

Configure the institutional Google Cloud OAuth consent application as internal, create a web client and register the exact browser-facing /auth/google/callback URI. The server performs code exchange, PKCE, state, nonce, ID token verification and verified hosted-domain checks. A current roster match or an existing compatible Google subject binding is required. The real account holder completes sign-in.

On the native host, send a private JSON object to npm run bootstrap:admin on standard input. Required fields are employeeId, officialName, email, designation, joiningDate and authorityReference. Use the authorized person's official values and ISO date. The command refuses a second bootstrap after any Admin appointment exists. Avoid putting personal data in the shell command line. A normal institutional Admin creates additional staff and their effective-dated appointments in the application.

Create departments, prepare and activate the applicable July–June year with the authorized calendar-month buffer, provision staff and teaching subjects, record teaching allocations and appoint DRC and HoD authorities. A HoD sets the departmental default quota. New offerings inherit that capacity on submission. Initial installation creates no fictional staff, departments or academic achievements.

## Imports and corrections

The Admin import page offers a blank CSV template for each supported kind. The same headers work in a single XLSX worksheet. Use official codes to reference departments, employees and subjects. Use ISO calendar dates. Upload, read the per-row results and resolve blocking rows. Revalidate if institutional records have changed, then explicitly confirm the batch. Preview writes are rolled back. One commit applies all rows and records the batch outcome. Re-uploading identical content returns its existing batch. Official identity conflicts require authorized correction.

Use the staff employment history for separation and rejoining. Role end dates and separation dates are exclusive for current authority. The separation date is the first day with no operational access. Use appointment history and official records for disputed chronology. The identity provisioning page revokes a prior Google binding and sessions for an independently authorized correction.

## Backup and restore

Run npm run backup with native pg_dump available and read access to the evidence directory. The logical dump and evidence inventory use the same exported repeatable-read PostgreSQL snapshot. Evidence is copied and hashed before the backup directory is finalized. Preserve the manifest, database.dump and evidence files together on protected storage, alongside a separately secured copy of the service configuration. Incomplete backups retain a pending directory for investigation.

Run npm run restore:drill -- /absolute/path/to/completed-backup with TEST_DATABASE_URL on an authorized isolated PostgreSQL server, using a role able to create a new database. The drill validates the manifest, creates a fresh database from template0, restores the dump and copies matching evidence to a separate directory. It compares migration checksums, file hashes and sizes and runs reconciliation reads. Record the generated database and directory for controlled cleanup. The test suite also exercises a separate offline cold-cluster copy/restore with a randomly created local test cluster. The two recovery methods have independent verification status.

## Runtime checks and recovery

Use /health/live for process health and /health/ready for database readiness. Admin operations displays the migration ledger and reconciliation jobs. After a restart, check completed jobs, effective authority, pending deadlines and evidence storage. Corrections and ordinary decisions require the submitted record version. On conflict, reopen the record and inspect the recorded actor, decision and time before acting.

Run npm run verify for the disposable native suite. It starts its own compiled API on loopback. npm run test:queries uses a fresh isolated PostgreSQL cluster and the installed TypeScript compiler. npm run test:concurrency creates its own cluster and uses two native psql sessions on a private Unix socket. The native runner installs Chromium and provisions disposable opaque sessions. The separate institutional sign-in and usability checks require the account holders. Record live integration and operational readiness separately from test fixtures.

An Admin can authorize a prepared year before July 1. The authorization is recorded immediately. Reconciliation activates it when its dates become current and closes elapsed active years. Missing configuration produces one alert per Admin per academic year. API date checks continue even when the scheduler is offline. A failed reconciliation rolls back that attempt's changes, preserves a safe SQLSTATE on its job and retries after increasing delays. The job history records the attempt count. Six consecutive failures mark that job failed. Inspect the cause before relying on later reconciliation passes.

For authenticated browser acceptance, use isolated account-holder sessions created through the ordinary Google login. Supply private Playwright storage-state file paths in AKUS_E2E_ADMIN_STATE, AKUS_E2E_FACULTY_STATE, AKUS_E2E_DRC_HEAD_STATE, AKUS_E2E_HOD_STATE and AKUS_E2E_PRINCIPAL_STATE. Keep the files and authenticated screenshots on the approved machine. npm run test:accounts requires all five states and checks the effective roles, real read endpoints, workspace denial, four viewport widths, accessibility and mobile drawer focus. Expired sessions require the account holder to sign in again.

## Persistent local verification database

Use `npm run db:local-test -- status` to compare the workspace-owned test ledger with migration names and SHA-256 digests. `npm run db:local-test -- migrate` creates the private cluster on first use and applies pending migrations transactionally. `npm run db:local-test -- test tests/integration/calendar.sql` executes a selected regression and rolls back its fixtures. The native PostgreSQL backend opens the isolated data directory exclusively without a network listener. The cluster and its lock live under the ignored `.local/verification-postgres` directory. The operational runner continues to use its privately configured DATABASE_URL.

The mutation suite starts its own local Fastify process at 127.0.0.1:41973. Use a separately provisioned PostgreSQL database named akus_test or akus_test_* with migrations, authentic institutional test sessions, an active year, an applicable departmental quota and a built frontend. Supply TEST_DATABASE_URL and AKUS_E2E_EVIDENCE_DIR, which must identify private test storage. Supply the same faculty, DRC and HoD state variables documented above. Cookies must be valid for the isolated service. AKUS_E2E_WORKFLOW_INPUT points to a private JSON document with ordinary and direct objects. Each contains preview, purpose, recommendation, finalReason and rejectionReason for an authorized offering and departmental decision. Run npm run test:workflows. The tests inspect the held, confirmed and released origin reservation and final decision history. They leave their acceptance records in the isolated database.

The same isolated suite checks Admin imports and Principal oversight. Provide a one-row authorized department CSV or XLSX file in `AKUS_E2E_DEPARTMENT_FILE` and its new official code in `AKUS_E2E_DEPARTMENT_CODE`. The test validates and commits the file, sends it again, and verifies that the department and batch are unique. For the Principal drilldown, set `AKUS_E2E_REPORT_YEAR`, `AKUS_E2E_REPORT_DEPARTMENT` and `AKUS_E2E_REPORT_STAFF` to existing UUIDs from the isolated records. Use an authorized Principal session without an Admin appointment for the write-denial check.

## Native release verification

Use `npm run test:native -- --check` to check the required native tools and installed workspace before setup. Run `npm run test:native -- --browser` as an ordinary user in a normal project terminal with Node 24, npm, Bash, curl, PostgreSQL server and matching client tools, btree_gist, and the clamd and clamdscan binaries on PATH. The runner checks race, clean installation, recovery and browser outcomes independently when their prerequisites succeed. The command resolves the locked packages in a new directory, builds both workspaces, creates a password-protected temporary loopback PostgreSQL cluster, migrates it, restarts it, bootstraps the isolated Admin and starts the compiled Fastify service. The service serves the React assets from the same origin. The runtime and test clusters have their own private credentials and data directories. Capture the terminal output in `.local/host-native.log` for the checkpoint record. Omitting `--browser` runs the HTTP, recovery and transaction checks. When the same locked install and race suite already passed, use `npm run test:native -- --from-http --browser` to resume with a fresh isolated database and the current application build.

The native test creates temporary opaque session records for role authorization and deletes them along with the cluster after the run. These sessions supply no evidence about Google authentication. Native Playwright uses an existing test catalogue entry for application submission. Institution-hosted acceptance separately requires normal Google sign-in, a real provider lookup and independent evidence verification.

For a private account-holder certificate run, configure the isolated mutation suite above and point `AKUS_E2E_CERTIFICATE_CASES` at the private JSON described by the schema in `tests/workflows/certificates.spec.ts`. Use distinct eligible approved applications for dual credit, two four-week courses in a year with zero initial progress, a historical year within its buffer and the manual reversal case. Supply the official link, genuine PDF, reviewer-confirmed checks, source fields and mappings for each. Missing certificate inputs fail the certificate suite. Documents, cookies and account-holder records stay outside the repository.

The full browser command requires access to the official NPTEL and SWAYAM previews. It includes the live lookup, scheduled retry and browser import. For focused general workflow regression on the current build, use `npm run test:native -- --core-workflows`. Set `AKUS_CORE_GREP` to a Playwright title pattern to run a specific general workflow, for example `AKUS_CORE_GREP="timely extension" npm run test:native -- --core-workflows`. The full release command `npm run verify` always runs every workflow. The focused run uses a disposable catalogue entry unless `AKUS_TEST_PROVIDER=1` is supplied.

The native browser harness prepares separate cases for Admin provisioning, transfer, temporary delegation and timely/expired extensions. To run these against a privately configured isolated installation, set `AKUS_E2E_PROVISIONING_CASE`, `AKUS_E2E_TRANSFER_CASE` and `AKUS_E2E_AUTHORITY_CASES` to owner-controlled JSON files matching the schemas in the workflow tests. Year rollover uses `AKUS_E2E_ROLLOVER_CASE` against a separate prepared acceptance installation with a planned year eligible to activate today. Run the rollover test there using `npm run test:workflows -- --grep 'effective year activation'`. Leave scheduler activity consistent with the intended setup so the explicit Admin activation step is still available. The test observes the actual institutional calendar.

The native harness also calls the production backup and isolated restore commands. It checks the full migration ledger and a small quarantined non-certificate fixture. A production recovery drill with authorized institutional evidence remains a separate gate.

The native browser command creates independent certificate and rollover databases. For a certificate-only regression use `npm run test:native -- --certificates-only` with Playwright Chromium installed. It starts clamd on a private socket and exercises the real file pipeline with a harmless local detection signature. Portable ClamAV installations can set `AKUS_TEST_CLAM_CERTS` to the packaged trusted certificate directory. For deployment, point `CLAMDSCAN_CONFIG` at the institutional clamd configuration if it uses a nondefault socket. Configure current vendor signatures and test detection on the installation host. Browser failure traces may contain session and evidence data. Keep them private.

## First institutional startup

Run these commands from the AKUS repository root as the approved operator. On this installation Node 24, the locked dependencies and both production builds are present. The private environment contains the live PostgreSQL connection. The compiled application runs as the native systemd **user** service akus.service. The approved host also uses a user service for ClamAV, a six-hour signature update timer and private PostgreSQL 17 client tools. Run the following in each operator shell, including the shell used for application startup and backups. Keep the workspace mounted and this service account's user manager running during service hours.

```bash
umask 077
source .local/host/tools.sh
systemctl --user is-active akus.service akus-clamd.service akus-freshclam.timer
systemctl --user list-timers akus-freshclam.timer
pg_dump --version
```

If the user manager restarted, use `systemctl --user start akus-clamd.service akus-freshclam.timer`. To check the installation after a scanner or storage change use `npm run scanner:check -- .local/host/controls/usr/share/clamav-testfiles/clam.pdf`. The check writes to a temporary directory inside the configured private evidence path and removes its controls. The protected `.local/host` paths are machine-specific. On a clean Ubuntu installation, install the distribution's clamd, clamdscan, freshclam and clamav-testfiles packages and use its default socket or set `CLAMDSCAN_CONFIG` to its configuration. Install native PostgreSQL clients compatible with the live server. A fresh checkout builds with `npm ci --include=dev && npm run build`. [ClamAV signature maintenance](https://docs.clamav.net/manual/Usage/SignatureManagement.html) · [PostgreSQL Ubuntu packages](https://www.postgresql.org/download/linux/ubuntu/)

### Live PostgreSQL

The first read-only check found PostgreSQL 17.2, one visible provider relation, an available btree_gist extension and an empty AKUS migration plan history with 28 pending files. The approved database role could create the schema. Keep `DATABASE_SCHEMA=akus`. On future credential rotation edit the existing mode-0600 `.env` privately or supply `DATABASE_URL` through the service environment. External targets use certificate-validated TLS. The runner accepts a direct postgresql URL and the optional sslmode query parameter. Avoid printing the file or connection string.

The owner accepted the full pre-migration logical backup as the recovery reference. The migration has already completed on this machine. **Use `npm run db:status` to inspect it.** All 28 checksums matched after restart. For a future installation or forward change, first record a restorable provider or native logical backup, inspect the target read-only, then use the migration command below if the ledger has pending files. The runner holds a lock and commits forward SQL and its ledger together. [Pre-migration archive and restore scope](checkpoints/0062.json)

```bash
npm run db:migrate && npm run db:status
```

Expect 28 applied files and an empty pending list. Keep inventory and backup output private. For a separate runtime role, supply its private credential after migration, with schema usage and the required table, sequence and routine access. The runtime readiness check must succeed using that credential.

### Configure real Google sign-in

In the institution-owned Google Cloud project, open **Google Auth Platform**. Set the approved application name and support contact in **Branding**. Choose **Internal** in **Audience** for the Workspace organization. In **Clients**, select **Create client → Web application**. The project operator needs permission to create an OAuth client (clientauthconfig.clients.create). Google’s OAuth Config Editor role includes client creation and related configuration permissions. [Google IAM permissions](https://docs.cloud.google.com/iam/docs/roles-permissions/oauthconfig) Add the exact browser-facing origin followed by `/auth/google/callback` under **Authorized redirect URIs**. AKUS exchanges the code on the server and requests `openid email profile`. [Google client setup](https://developers.google.com/workspace/guides/create-credentials) · [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)

On this host the current browser origin is **http://localhost:3000** and the exact authorized redirect is **http://localhost:3000/auth/google/callback**. The current web client is installed. The authorized System Administrator completed the callback and accessed the authenticated workspace. For initial setup on another approved installation, download its web client JSON privately and run the following from the checkout to install both fields without displaying them. The local importer checks the registered callback and preserves the other private settings.

```bash
read -r -p 'Path to downloaded Google web client JSON: ' AKUS_GOOGLE_FILE
node scripts/configure-google.mjs "$AKUS_GOOGLE_FILE" && systemctl --user restart akus.service
curl --silent --output /dev/null --write-out '%{http_code}\n' http://localhost:3000/auth/google/start
```

On a new installation a redirect confirms discovery and authorization start. The account holder completes the callback in the browser. On this host the existing binding and effective appointment were confirmed after actual sign-in. [Authentication checkpoint](checkpoints/0069.json)

Use the existing protected file or service environment. Preserve the rotated database connection. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` and `APP_BASE_URL` together. The origin, scheme and port must agree exactly with the registered client. For this machine alone, the implemented loopback pair is `http://localhost:3000` and `http://localhost:3000/auth/google/callback` with `COOKIE_SECURE=false`. For institutional LAN access, terminate HTTPS at the approved institutional proxy, use its HTTPS origin for both variables, and set `COOKIE_SECURE=true`. Keep Fastify on `APP_HOST=127.0.0.1`, `APP_PORT=3000`, with `NODE_ENV=production` and `SCHEDULER_ENABLED=true`. The callback enforces a verified cmrit.ac.in identity and active roster independently of the Google audience setting.

### Bootstrap and start

The initial Admin on this machine is already provisioned. Use normal Google sign-in. For a fresh installation, the authorized initial Admin supplies a private JSON file outside the checkout. Its six string fields are `employeeId`, `officialName`, `email`, `designation`, `joiningDate` (YYYY-MM-DD) and `authorityReference`. Use the official cmrit.ac.in address and actual authorization record. The bootstrap records the employee, employment, appointment and audit event transactionally. An existing Admin uses ordinary sign-in.

```bash
read -r -p 'Path to authorized Admin JSON: ' AKUS_ADMIN_FILE
npm run bootstrap:admin < "$AKUS_ADMIN_FILE"
```

On this installation use `systemctl --user restart akus.service` after a private configuration change. With the workspace volume mounted, `systemctl --user start akus.service` starts it after login. Use `npm run start:built` in a shell with the host tools loaded for a foreground installation with its service stopped. Check the running instance from a second terminal:

```bash
curl -fsS http://127.0.0.1:3000/health/live
curl -fsS http://127.0.0.1:3000/health/ready
```

Expect `{"status":"live"}` and `{"status":"ready"}`. The Admin opens `http://localhost:3000` on this host and signs in using the institutional Google account when prompted. An Admin account opens **Administration**. **Setup guide** shows record counts and the next setup action. Service readiness separately verifies the migration ledger.

### Onboard in institutional order

The menu on the left opens every list. In each list choose **Add**, or search for the existing record and select its row. Enter official records yourself. The checklist counts the people holding effective Faculty or DRC appointments separately from the bootstrap Admin. Departmental coverage and teaching counts use the institutional calendar.

| Who | Page | Record and check |
|---|---|---|
| Admin | `/admin/departments/new`, `/admin/academic-years/new` | Enter official departments, July–June year and approved buffer. Review and authorize activation on the academic-year detail page. |
| Admin | `/admin/staff/new` or `/admin/imports/new` | Record the employee ID, official email, department, effective joining date, initial role and source. For bulk work, choose the record type in Imports, download its CSV template or use the same headers on one XLSX worksheet. Validate and preview, resolve blocking rows, then confirm and commit. Open Import results to check the recorded outcome. Preserve the existing bootstrap identity. |
| Admin | `/admin/subjects/new`, `/admin/teaching-assignments/new` | Enter official subjects and allocations with faculty, year, effective date and source. Check the resulting subject and annual obligations. |
| Admin | `/admin/appointments/new`, `/admin/delegations/new` | Enter only authorized appointments and actual time-limited delegations. Confirm the current DRC and HoD are different people. |
| Current HoD | `/hod/quotas/default`, `/hod/quotas` | Set the authorized department/year default. Inspect exact offering reservations and apply an offering revision only when authorized. |

### Institutional acceptance and recovery

Use real account holders on the approved origin. Record the date, role, expected and actual outcome, and operator disposition privately. Keep documents, session cookies and Google tokens out of release notes.

| Account holder | Acceptance observation |
|---|---|
| Admin | Initial sign-in, binding and designation confirmed. Sign out and back in, reconcile official roster/teaching totals, test that an authorized unprovisioned participant receives the roster-denial page. |
| Faculty | Confirm the personal year and subjects, retrieve a real provider offering, and submit an authorized application. Confirm the held seat and deadline. Submit actual enrollment/exam evidence and a private certificate with its official issuer link when eligible. |
| DRC | Approve or reject an application with a reason. Confirm the HoD is told and has nothing left to approve, and that a personal application goes to the HoD alone. |
| HoD | Confirm that an approval by the DRC Head is final and can be rejected afterwards, which releases the original seat. One authorized departmental reviewer compares the genuine PDF, holder, score and official issuer, records a decision and checks the applicable credits. |
| Principal | Compare department/year totals against official records, drill into an authorized faculty record and verify read-only scope. |

Exercise exceptional or reversing decisions on an authorized isolated acceptance installation. Include the institution's supported browsers, keyboard navigation, zoom/reflow, reduced motion and screen-reader feedback. Confirm a wrong-domain sign-in is denied. The automated account checks can supplement these observations using the five private storage-state paths documented above: set `E2E_BASE_URL` to the actual browser origin and run `npm run test:accounts`.

From the shell with host tools loaded, run `npm run backup`. Set `TEST_DATABASE_URL` privately to a separate approved PostgreSQL server on which the drill may create a fresh database. Supply the exact backup directory reported by the command:

```bash
read -r -p 'Completed AKUS backup directory: ' AKUS_SNAPSHOT
npm run restore:drill -- "$AKUS_SNAPSHOT"
```

Record verified ledger, file hashes, reconciliation results and the location of the protected service configuration. The owner records acceptance only after these institutional results are available.

The approved host also has a private native drill wrapper. Run `bash .local/host/restore-approved-backup.sh "$AKUS_SNAPSHOT"` to use its separate loopback PostgreSQL 17 data directory. The initial AKUS backup at `backups/akus-1796511797589` was restored on December 6. The `restore-verified` receipt is inside the snapshot. The service definitions and non-secret runtime configuration are preserved under `backups/installation-config-0064`. Retain private credentials separately with the authorized operator.

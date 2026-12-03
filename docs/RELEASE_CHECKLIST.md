# Institutional release decision

**NO-GO.** Results below apply to the extracted workspace. The isolated PostgreSQL suites exercise database behavior. Release requires the signed-in workflow, a recoverable operational installation and account-holder acceptance.

| Gate from §34 | Evidence available | Remaining acceptance |
|---|---|---|
| Native runtime, no Docker or Python | Node 24, native PostgreSQL 16 and shell tools ran the isolated checks. Application and maintenance sources use TypeScript, JS, SQL and shell. | Clean npm install, lockfile and complete workspace build. |
| Real persistence and migrations | 001–022 committed, read after restart, and restored into a second directory in the cold backup test. A separate persistent verification cluster holds all 22 matching digests. | Inspect real operational target read-only, validate its recovery point, then migrate and compare the ledger. |
| Onboarding, roster and live OIDC | Bootstrap, identity binding and session code present. | Authorized initial Admin, current roster, real Google login, mismatch/denial, revocation and rejoin sessions. |
| Scoped authority | SQL assertions cover independent departmental review, self-decision refusal, action-limited delegation and revocation. | Direct HTTP and file access under each role, including stale sessions and transfer. |
| Course import and repeat | Unit checks cover supported URLs and normalized identities. Reviewer SQL tests exercise prior outcome conflict. | Real provider fields and error states, simultaneous import and distinct-course identity ambiguity. |
| Quota race | Single-client SQL holds one seat and rejects a second application after capacity is reached. | Run the two-process last-seat test on a socket-capable machine. |
| Ordinary approval and direct DRC route | academic_workflow.sql asserts both routes, occupied seat and historical decisions. | Signed-in faculty, DRC and HoD journey. |
| Certificate upload, first approval, correction | SQL covers first acceptance, duplicate refusal and reversal; private file format checks ran. | Genuine scanned PDF and official link, private download, rejection and authorized correction from the UI. |
| Strict duration, two four-week courses, multiple Silver mappings and dual credit | credit_boundaries.sql covers 4/8/12 weeks, 74.99/75, selective reversal and simultaneous annual/subject credit. | Actual evidence through authenticated review screens. |
| Academic year, one clock and late requests | Calendar boundary, June 30 joiner, stale decision, late extension rejection and timely evidence reviewed after expiry have SQL coverage. | Browser year selection, explicit activation and buffer workflow through rollover. |
| Transfer, authority change and separation | SQL covers origin reservation, historical attribution, authority expiry/revocation, rejoin, chronology and DRC becoming Acting HoD. | Cross-department UI/HTTP access and genuine historical evidence. |
| Historical reporting | Historical snapshots, attribution, denominator and repeat capture assertions pass. | Reconcile CSV exports and per-person drilldowns with authorized institutional records. |
| Imports and profile corrections | Admin staging/confirmation, official correction routes and screens exist. SQL covers employee ID correction and employment request closure against an actual separation record. | Real CSV/XLSX preview, failed rows, commit/reimport and notification journeys. |
| Complete routes, responsiveness and accessibility | Frontend strict typecheck, production build, component routing for 168 paths and six public-page DOM/structural axe checks. | Authenticated route inventory, keyboard and focus, axe, zoom and screenshots at 1440/1024/768/390. |
| Backup and scheduler recovery | Cold isolated restore and ledger readback passed. Expiry, delayed retry following an actual SQL error, duplicate alerts and authorized year activation exercised in PostgreSQL. | Snapshot-consistent logical dump with genuine evidence, isolated restore drill and service restart. |
| Persistent resume and limitations | Numbered checkpoints, hashes, task registry and test results are present. | Verify handoff on the installation host. Git metadata is unavailable here. |

Database scenario files are under `tests/integration`. The recorded command outcomes and dependency differences are in `docs/TEST_RESULTS.md`. The 14 signed-in acceptance journeys in §30 remain open.

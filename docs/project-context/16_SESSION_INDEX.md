# Session index

The dated export is a single conversation with interruptions. The ranges below are one-based lines in the original private export. Topic descriptions summarize user requests. Checkpoints and test records establish outcomes. Keep the export private. [Open local export](../codex-history/session-01.md)

## Export coverage

Processed 83016 lines in streaming batches through EOF, SHA-256 5ad772b81af126d4f0c435ebd9ba8204a09ec33ebee4036f6464ed8c7e2e28f9. Headings: {"User":23,"Assistant":73,"Activity":1139}. Activity blocks contribute file/topic evidence only. Historical commands were not run.

| Export lines | User request or decision | Referenced implementation examples |
|---|---|---|
| 3–5296 | Build native AKUS; create persistent state before implementation | `scripts/resume.mjs`, `apps/api/src/server.ts`, `scripts/database.ts`, `scripts/bootstrap.ts` |
| 5297–7259 | Resume against repository and actual migration state | `scripts/recovery.ts`, `apps/api/src/academic.ts`, `apps/api/src/auth.ts`, `apps/api/src/database.ts` |
| 7260–8594 | Offline npm cache question and brief reply without a bundle path | `apps/api/src/evidence.ts`, `database/migrations/006_employment_outcomes.sql`, `apps/web/src/application-workflow.tsx`, `apps/web/src/nptel.tsx` |
| 8595–8606 | Resume interrupted implementation | Continuation or owner reply |
| 8607–16071 | Resume from the durable registry and tests | `database/migrations/005_administration.sql`, `apps/api/src/operations.ts`, `apps/web/src/settings.tsx`, `apps/api/src/academic.ts` |
| 16072–21873 | Resume; preserve completed functionality | `apps/api/src/database.ts`, `scripts/database.ts`, `scripts/test-postgres.sh`, `scripts/recovery.ts` |
| 21874–24928 | Continue from incomplete task | `scripts/resume.mjs`, `apps/api/src/database.ts`, `scripts/database.ts`, `scripts/local-test-db.sh` |
| 24929–29197 | 0023 release plan, installation, concurrency, five institutional roles, audit | `scripts/test-concurrency.sh`, `scripts/resume.mjs`, `apps/api/src/database.ts`, `scripts/database.ts` |
| 29198–32751 | Interrupt recovery, certificate spec and traceability | `tests/workflows/certificates.spec.ts`, `scripts/resume.mjs`, `apps/api/src/database.ts`, `scripts/database.ts` |
| 32752–37492 | Missing ripgrep on native PATH and prerequisites | `scripts/test-native.sh`, `tests/integration/native-http.ts`, `tests/workflows/transfer-rollover.spec.ts`, `tests/workflows/certificates.spec.ts` |
| 37493–40447 | 0031 host passes and SQL syntax error near day | `tests/integration/native-http.ts`, `scripts/test-native.sh`, `scripts/local-test-db.sh`, `scripts/database.ts` |
| 40448–48098 | Reconcile host logs, security advisory and compiled delivery | `apps/api/src/server.ts`, `tests/integration/native-http.ts`, `tests/integration/compiled-service.mjs`, `scripts/test-native.sh` |
| 48099–55088 | Four responsive failures, six workflow timeouts, five skipped workflows | `tests/workflows/application.spec.ts`, `tests/workflows/authority-deadlines.spec.ts`, `tests/workflows/institution.spec.ts`, `tests/workflows/transfer-rollover.spec.ts` |
| 55089–61389 | 25 migrations, employment correction, scheduler and restore | `apps/api/src/academic.ts`, `apps/api/src/database.ts`, `apps/api/src/imports.ts`, `apps/api/src/institution.ts` |
| 61390–66416 | Repeat of interruption recovery priorities | `tests/workflows/transfer-rollover.spec.ts`, `tests/workflows/certificates.spec.ts`, `scripts/test-native.sh`, `tests/workflows/rollover-fixture.ts` |
| 66417–66484 | 0049 certificate and browser evidence, scanner and acceptance | Continuation or owner reply |
| 66485–71886 | Repeat of 0049 request; reconcile actual reports | `tests/workflows/institution.spec.ts`, `tests/integration/native-http.ts`, `tests/workflows/certificate-fixture.ts`, `scripts/local-test-db.sh` |
| 71887–74807 | 0053 Principal detail route and release gates | `tests/workflows/authority-deadlines.spec.ts`, `tests/workflows/institution.spec.ts`, `tests/workflows/oversight-import.spec.ts`, `tests/workflows/transfer-rollover.spec.ts` |
| 74808–76446 | Live Admin-only landing, two HTML 404s, setup and import polish | `apps/api/src/admin-operations.ts`, `apps/api/src/auth.ts`, `apps/api/src/institution.ts`, `apps/web/src/admin-records.tsx` |
| 76447–79155 | Owner identifies the authorized Chrome profile | `apps/api/src/institution.ts`, `apps/web/src/admin-setup.tsx`, `tests/workflows/institution.spec.ts`, `apps/web/src/administration-actions.tsx` |
| 79156–82842 | Recover 0072 Admin results, complete inventory and practical operating guide | `apps/api/src/admin-operations.ts`, `apps/api/src/auth.ts`, `apps/api/src/institution.ts`, `apps/api/src/read-models.ts` |
| 82843–82866 | 0078 baseline, manual acceptance and narrowly scoped future changes | Continuation or owner reply |
| 82867–83016 | Run installed AKUS locally | Continuation or owner reply |

## Local Codex rollouts

Filenames below are relative to the operator’s private `~/.codex/sessions/` tree. Dates are encoded in local filenames; recorded event timestamps are UTC. These files are outside Git. Automated approval reviews are derived evidence, not additional institutional decisions. Filenames identify originals without copying message payloads.

| Original file | Scope and activity | Public-message topics or source leads |
|---|---|---|
| `2026/11/16/rollout-2026-11-16T00-00-10-01a1e079-53d5-7ae1-b2b3-b53c7f9a6bca.jsonl` | November predecessor; phased predecessor implementation, roster matching, provider search, manuals (13591 records) | identity, native execution, roles · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/16/rollout-2026-11-16T00-16-31-01a1e088-4dc9-7e31-9d4f-82e45420913c.jsonl` | November predecessor; automated command review (264 records) | native execution, imports, roles · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/16/rollout-2026-11-16T09-43-01-01a1e28e-f411-7803-a901-f5e99d041775.jsonl` | November predecessor; automated command review (280 records) | native execution, roles, imports · `README.md`, `TEST_RESULTS.md` |
| `2026/11/16/rollout-2026-11-16T23-47-39-01a1e594-3cd5-7fa2-bb0b-358ca5e59596.jsonl` | November predecessor; automated command review (32 records) | imports, roles, native execution · `BUILD_PROGRESS.md`, `TEST_RESULTS.md` |
| `2026/11/17/rollout-2026-11-17T00-27-26-01a1e5b8-a862-75b2-b591-b1000d16a999.jsonl` | November predecessor; automated command review (155 records) | native execution, imports, roles · `BUILD_PROGRESS.md`, `TEST_RESULTS.md` |
| `2026/11/17/rollout-2026-11-17T01-09-30-01a1e5df-294d-7ba1-9b47-78f544211d3d.jsonl` | November predecessor; automated command review (185 records) | imports, provider, identity · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/17/rollout-2026-11-17T01-29-48-01a1e5f1-c0d5-7783-8d9a-5bdbe04eb88c.jsonl` | November predecessor; automated command review (149 records) | imports, identity, native execution · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/17/rollout-2026-11-17T18-29-02-01a1e996-e5c1-70e1-b8c1-121858b72fad.jsonl` | November predecessor; automated command review (79 records) | provider, identity, roles · `BUILD_PROGRESS.md`, `TEST_RESULTS.md` |
| `2026/11/17/rollout-2026-11-17T19-06-39-01a1e9b9-5500-7140-8fea-1d4c697cf950.jsonl` | November predecessor; automated command review (97 records) | imports, provider, native execution · `BUILD_PROGRESS.md`, `TEST_RESULTS.md` |
| `2026/11/17/rollout-2026-11-17T23-43-06-01a1eab6-6bc1-7292-a800-9d4fb60c3cc7.jsonl` | November predecessor; automated command review (187 records) | roles, provider, imports · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/18/rollout-2026-11-18T04-49-50-01a1ebcf-3e14-7441-8850-dabe2b247754.jsonl` | November predecessor; little or no substantive exchange (3 records) | No feature decision evidenced |
| `2026/11/18/rollout-2026-11-18T04-49-50-01a1ebcf-3ebe-7573-b11e-cd87db121cec.jsonl` | November predecessor; little or no substantive exchange (3 records) | No feature decision evidenced |
| `2026/11/18/rollout-2026-11-18T08-58-10-01a1ecb2-9c95-74b2-ad07-1f2e4787d06c.jsonl` | November predecessor; little or no substantive exchange (13 records) | No feature decision evidenced |
| `2026/11/18/rollout-2026-11-18T18-59-58-01a1eed9-9117-7de0-86cd-46e8091fec77.jsonl` | November predecessor; automated command review (45 records) | identity, provider, native execution · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/18/rollout-2026-11-18T19-06-21-01a1eedf-6a4f-7fe0-a279-056ad7d5da0d.jsonl` | November predecessor; automated command review (291 records) | imports, provider, native execution · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/19/rollout-2026-11-19T00-50-16-01a1f01a-4735-7c23-99ba-19c53c346338.jsonl` | November predecessor; automated command review (147 records) | provider, imports, review · `BUILD_PROGRESS.md`, `TEST_RESULTS.md` |
| `2026/11/19/rollout-2026-11-19T16-11-15-01a1f365-783a-7650-9814-7d1fac471b96.jsonl` | November predecessor; automated command review (55 records) | roles, provider, native execution · `BUILD_PROGRESS.md`, `TEST_RESULTS.md` |
| `2026/11/19/rollout-2026-11-19T16-37-49-01a1f37d-c7ee-73e3-9827-8eeb632c4066.jsonl` | November predecessor; automated command review (420 records) | imports, roles, native execution · `BUILD_PROGRESS.md`, `TEST_RESULTS.md` |
| `2026/11/20/rollout-2026-11-20T03-31-51-01a1f5d4-9456-75a2-a053-f5311217fa9a.jsonl` | November predecessor; automated command review (161 records) | native execution, imports, review · `BUILD_PROGRESS.md`, `TEST_RESULTS.md` |
| `2026/11/20/rollout-2026-11-20T15-09-51-01a1f853-9a76-78c3-b868-d50dd3ad55cc.jsonl` | November predecessor; automated command review (69 records) | native execution, imports, identity · `BUILD_PROGRESS.md`, `TEST_RESULTS.md` |
| `2026/11/20/rollout-2026-11-20T15-15-07-01a1f858-7076-77f2-8ca7-54e67298fe9a.jsonl` | November predecessor; automated command review (164 records) | native execution, review, imports · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/20/rollout-2026-11-20T15-27-06-01a1f863-68ec-7fc0-8514-7281ebc66f74.jsonl` | November predecessor; automated command review (172 records) | imports, native execution, roles · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/20/rollout-2026-11-20T21-03-08-01a1f997-0d3c-71c2-b3a5-1e2cb987397e.jsonl` | November predecessor; automated command review (150 records) | provider, native execution, imports · `PHASE7_CHECKLIST.md`, `BUILD_PROGRESS.md` |
| `2026/11/21/rollout-2026-11-21T02-03-02-01a1faa9-9c52-7451-98fb-28c397d8a021.jsonl` | November predecessor; automated command review (433 records) | recovery, imports, provider · `PHASE7_CHECKLIST.md`, `BUILD_PROGRESS.md` |
| `2026/11/21/rollout-2026-11-21T14-46-51-01a1fd64-e8bd-71d0-9433-ab6e35b65e21.jsonl` | November predecessor; automated command review (92 records) | imports, roles, provider · `PHASE8_CHECKLIST.md`, `TEST_RESULTS.md` |
| `2026/11/21/rollout-2026-11-21T16-30-03-01a1fdc3-64cf-7762-997d-a08977fc08fb.jsonl` | November predecessor; automated command review (330 records) | native execution, identity, imports · `PHASE8_CHECKLIST.md`, `TEST_RESULTS.md` |
| `2026/11/21/rollout-2026-11-21T19-31-09-01a1fe69-3159-7f71-9b2a-eef511713a2f.jsonl` | November predecessor; little or no substantive exchange (3 records) | No feature decision evidenced |
| `2026/11/21/rollout-2026-11-21T19-51-09-01a1fe7b-820c-70a0-9310-437a0e19e752.jsonl` | November predecessor; automated command review (93 records) | native execution, recovery, release · `SECURITY_REVIEW.md`, `EXTERNAL_DEPENDENCIES_AND_POLICIES.md` |
| `2026/11/21/rollout-2026-11-21T19-58-35-01a1fe82-4f68-7560-bdfc-e36adf889861.jsonl` | November predecessor; automated command review (343 records) | native execution, imports, identity · `SECURITY_REVIEW.md`, `EXTERNAL_DEPENDENCIES_AND_POLICIES.md` |
| `2026/11/21/rollout-2026-11-21T22-08-54-01a1fef9-9dcf-75c0-b682-a13e9fe96a65.jsonl` | November predecessor; automated command review (247 records) | native execution, recovery, identity · `SECURITY_REVIEW.md`, `EXTERNAL_DEPENDENCIES_AND_POLICIES.md` |
| `2026/11/21/rollout-2026-11-21T22-24-20-01a1ff07-bf76-7d51-964a-dffbda61c4a7.jsonl` | November predecessor; automated command review (79 records) | recovery, native execution, identity · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/22/rollout-2026-11-22T19-07-48-01a2037a-2ca3-77f0-a506-c2128f1bd5ec.jsonl` | November predecessor; automated command review (386 records) | recovery, native execution, roles · `README.md`, `TEST_RESULTS.md` |
| `2026/11/22/rollout-2026-11-22T21-16-49-01a203f0-4cc0-7c80-814f-34955257bac3.jsonl` | November predecessor; automated command review (149 records) | identity, roles, imports · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/22/rollout-2026-11-22T21-48-15-01a2040d-134f-7553-83f7-f94e088d1f58.jsonl` | November predecessor; automated command review (327 records) | identity, native execution, imports · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/22/rollout-2026-11-22T22-27-48-01a20431-4a62-7fa2-a40c-160546271e23.jsonl` | November predecessor; automated command review (20 records) | native execution, imports, identity · `AKUS_UIUX_BLUEPRINT.md`, `AGENTS.md` |
| `2026/11/25/rollout-2026-11-25T01-58-30-01a20f3e-e61c-74f1-be1f-b1de5af66ce4.jsonl` | November predecessor; automated command review (69 records) | imports, identity, recovery · `FIVE_REAL_USERS_UAT.md`, `README.md` |
| `2026/11/25/rollout-2026-11-25T02-03-52-01a20f43-d1db-7fe2-8f93-81cb4032e742.jsonl` | November predecessor; little or no substantive exchange (3 records) | No feature decision evidenced |
| `2026/11/25/rollout-2026-11-25T02-03-53-01a20f43-d500-78b0-a468-2b70c09f7710.jsonl` | November predecessor; automated command review (98 records) | roles, identity, native execution · `FIVE_REAL_USERS_UAT.md`, `README.md` |
| `2026/11/25/rollout-2026-11-25T04-40-38-01a20fd3-5688-7493-9eee-ce407cdd747d.jsonl` | November design/reconstruction; knowledge consolidation, policy answers and prototype start (1138 records) | review, provider, roles · `AGENTS.md`, `SESSION_HANDOFF.md` |
| `2026/12/03/rollout-2026-12-03T15-47-23-01a23b68-a64b-7b92-af47-0efc8d8a3a2d.jsonl` | December checkout; main development, overlaps export; also contains the migration request (7289 records) | release, native execution, review · `AGENTS.md`, `MASTER_SPECIFICATION.md` |
| `2026/12/06/rollout-2026-12-06T04-13-33-01a24860-8093-7cc3-a915-fe3f4e4b9236.jsonl` | December checkout; live migration, bootstrap verification, OIDC configuration and confirmed login (1633 records) | identity, native execution, roles · `AGENTS.md`, `CURRENT_STATE.md` |
| `2026/12/07/rollout-2026-12-07T01-49-43-01a24d03-2c67-7801-9605-1cddc7832542.jsonl` | December checkout; little or no substantive exchange (4 records) | No feature decision evidenced |
| `2026/12/18/rollout-2026-12-18T20-36-16-01a289b0-858d-7551-9fa7-5e20515f891a.jsonl` | December checkout; little or no substantive exchange (10 records) | No feature decision evidenced |
| `2026/12/18/rollout-2026-12-18T20-36-48-01a289b0-ff8d-7b91-b49d-8a50eef730da.jsonl` | December checkout; little or no substantive exchange (2 records) | No feature decision evidenced |

Matched 44 rollouts by recorded AKUS working directory including metadata-only launches. November workspaces have different architectures. The December 6 local installation thread supplements the primary export. Short or metadata-only launches cannot establish completed work. A complete export of the original 40-part requirements discussion was not identified. Unrelated account conversations were excluded.

## Adjacent project notes

The parent flow.txt requests consolidation of the agreed design. The earlier 2/akus workspace contains BUILD_PROGRESS.md, POLICY_GAPS.md and TEST_RESULTS.md. The earlier 2/temp/akus workspace contains PROJECT_KNOWLEDGE and prompt/answer files. Treat these as predecessor records. Canonical rule precedence is in MASTER_SPECIFICATION §1 and §5. The local Codex memory store contained zero stage1_outputs at inspection.
## Archived copies and earlier notes

The older workspace contains four private archive folders under `.akus-private-archive/`. Each holds a copy of the indexed November 25 rollout. A streamed byte-prefix comparison against its original matched in all four cases.

| Archive UTC folder | JSONL records | Last event UTC on Nov 25 | SHA-256 prefix |
|---|---:|---|---|
| 20261125T001553793006Z | 200 | 00:15:53.642 | ea6e207c2a0d |
| 20261125T002633874241Z | 365 | 00:26:33.698 | 0531764b3a46 |
| 20261125T002719033698Z | 395 | 00:27:18.880 | fca41ea39ade |
| 20261125T075356489142Z | 552 | 07:53:56.327 | 745b65c7044a |

The predecessor's 19-file PROJECT_KNOWLEDGE includes the historical record manifest, D01–D16 decisions, source map, coverage and traceability, workflows, UI handoff, policies, open items and manual recovery design. The adjacent promt.txt, answer.txt, t.txt, start.txt and uiux.txt explain the original design consolidation. The earlier November implementation's BUILD_PROGRESS.md, POLICY_GAPS.md and TEST_RESULTS.md refer to a different codebase. Its acceptance claims do not transfer to this checkout. See [decision reconciliation](05_ARCHITECTURAL_DECISIONS.md).

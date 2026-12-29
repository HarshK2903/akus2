# Feature and acceptance tracker

Status reproduces the task registry at checkpoint 0078. VERIFIED is an historical acceptance classification; a dependency with pending real-user UAT can still have enough isolated evidence for a dependent implementation to pass. No task status was changed during knowledge transfer. [Source of truth](../../.agent/task-registry.json) · [Traceability](../REQUIREMENTS_TRACEABILITY.md)

| Task | Dependencies | Registry status | Acceptance criterion | Remaining recorded blocker |
|---|---|---|---|---|
| T00 Durable recovery | — | VERIFIED | Inspect repo/environment, Git, persist master/AGENTS/task registry/traceability/checkpoint. If existing, preserve correct work and reconcile, never regenerate blindly. | None recorded for this task |
| T01 Native runtime and workspaces | T00 | VERIFIED | Native Node/npm workspaces, strict TS, Fastify/React, contracts/env/logging/health/lint/test, frontend talks to actual backend. | None recorded for this task |
| T02 PostgreSQL and migrations | T00 | VERIFIED | Secure real DB read-only inspection, migration plan and safe apply, transactions/repos, isolated test database, verify persistence. | None recorded for this task |
| T03 Institutional records | T02 | VERIFIED | Institutional core staff/dept/employment/AY/subjects/teaching/roles/delegations/onboarding. | None recorded for this task |
| T04 Identity and sessions | T03 | VERIFICATION_PENDING | Google OIDC, session, identity link, scope guards, bootstrap and real login where permitted. | Real account-holder access for other roles and outstanding institutional UAT. |
| T05 Administrative workflows | T03, T04 | VERIFIED | Complete Admin pages/imports/corrections, institutional setup through UI. | None recorded for this task |
| T06 Application shell | T01 | VERIFIED | Shared shell/tokens/sidebar/year/nav/tables/forms/feedback/responsive. | None recorded for this task |
| T07 Course registry and quotas | T02, T03 | VERIFIED | Provider adapter/title normalization/offering/default quotas/atomic reservation/reconciliation, live fetch and concurrency test. | None recorded for this task |
| T08 Applications and authority | T04, T07 | VERIFIED | Draft/submit/review/final/direct/rejection/withdrawal/transfer/timeline end-to-end. | None recorded for this task |
| T09 Participation and deadlines | T08 | VERIFICATION_PENDING | Participation/enrollment/exam/deadline/extension/countdown/expiry. | Institutional participants must confirm genuine external enrollment, exam and evidence on the approved installation. |
| T10 Certificate evidence | T09 | VERIFICATION_PENDING | Private PDFs/verification links/checklist/first approval/reject/correction/history. | Genuine document, issuer and authorized account-holder review. |
| T11 Compliance | T03, T10 | VERIFIED | Annual+Silver engines, mappings, dual credit, recalculation/boundaries. | None recorded for this task |
| T12 Reports and oversight | T08, T11 | VERIFIED | DRC/HoD/Principal workspaces, real reports/audit/export/history. | None recorded for this task |
| T13 Recovery and scheduled work | T02 | VERIFIED | Scheduler/outbox/notifications/backup/restore/startup recovery/provider failure/admin operations. | None recorded for this task |
| T14 Security and concurrency | T04, T07, T08, T09, T10 | VERIFIED | Security authorization/file/SSRF/session/concurrency/deadline/transfer/role/separation tests. | None recorded for this task |
| T15 Interface acceptance | T05, T06, T12 | VERIFICATION_PENDING | Every route, no dead navigation, visual and responsive/accessibility verification, remove fake functionality. | Complete account-holder accessibility and usability acceptance, including the public DOM checks requiring manual assessment. |
| T16 Release verification | T13, T14, T15 | VERIFICATION_PENDING | Clean native install/build/typecheck/lint/unit/integration/E2E/dependency review/migration verification/docs/release decision/checkpoint. | Official operational records, genuine issuer-backed evidence and account-holder acceptance for wider institutional use. |

Checkpoint 0081 corrected routing, tasks, notices, imports, wording and screens across T03 to T15. The registry status is unchanged because the remaining blockers need real account holders and official records.

Checkpoint 0086 changed approval to one decision by the DRC Head or the HoD, opened every special case to both, arranged staff by department and rebuilt the opened records. The registry status is unchanged.

## Feature boundaries

- Implemented and accepted locally: five-role routing and scoping, staff/teaching/year/authority lifecycle, canonical offers and quotas, application/withdrawal and exceptional review, immutable evidence and corrections, annual/Silver calculations, reports, imports, inbox and recovery. The final Admin batch exercised six workflows and two browser tests after provisioning disposable records. See 13 for exact scope.
- Implemented with remaining external proof: T04 genuine role-holder access beyond the Admin, T09 actual enrollment/exam evidence, T10 genuine issuer-backed review, T15 human accessibility/usability acceptance, T16 official sign-off. These are five separate gates; owner sign-in alone cannot close them.
- Explicit future scope: Technical Talks and External Events each have a landing page. No approved delivery schedule or detailed workflow for either was recovered.
- Superseded ideas: mandatory per-offering publication, topic-based pools, 8-week annual credit, strict pre-enrollment chronology, second certificate approval, the December DRC → HoD order for applications (until 30 December 2026) and forced independent re-recommendation on a valid Acting HoD transition. Their replacements and rationale are in 14 and 05.
- Pending institutional decisions: exceptional emerging-course authority, self-interested promotion with no independent final authority, late first evidence, disputed historical certificate timing and extra teaching attestation. Preserve the restricted outcomes described in master §33 until clarified.

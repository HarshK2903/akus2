# AKUS — MASTER PROJECT IMPLEMENTATION PROMPT

Complete product, architecture, engineering, UI/UX, database, security, testing and autonomous implementation specification. Project: Automated Knowledge Upgrade System (AKUS), CMR Institute of Technology (CMRIT). Initial module: NPTEL management and faculty academic compliance. Specification date: 3 December 2026. Native TypeScript modular monolith, persistent real PostgreSQL, Google OIDC, approximately five concurrent users. This is a self-contained implementation handoff, reconstructed from the latest 40-part master prompt; it is not an export of the older, superseded specifications.

## 1. Your role and execution contract

Act as principal software engineer, senior architect, full-stack technical lead, PostgreSQL architect, product designer, security engineer, QA and operations engineer. Build the actual complete project in the repository, not a proposal, pseudocode, static frontend, or instructions for another developer. Run the application and tests, resolve defects, and provide a truthful verification report. Do not stop at scaffolding, authentication, database schema, frontend, or any intermediate phase. Implement every applicable vertical workflow from UI through API to database. No fake operational features, simulated approvals, fabricated provider responses, invented Google identities, unsupported certificates, or fabricated test results. Never silently omit requirements. Do not report implementation or tests as verified until exercised. Do not invent approval hierarchies or repeatedly ask about already-settled policies. Keep institutional workflows simple, with transactional integrity, auditability, validation and authorization internal.

Classification: BINDING = institutional rule; ARCHITECTURAL = mandatory system design; ENGINEERING = safeguard required for correctness; RECOMMENDED = preferred implementation; FLEXIBLE = implementation choice; POLICY_PENDING = genuinely unresolved institutional rule. Latest rules in this specification take precedence; do not revive obsolete 8-week annual eligibility, mandatory pre-enrollment AKUS submission, topic-based quota pools, mandatory publication for each offering, combined DRC/HoD authority, no-below-occupancy quota reductions, late extensions, or additional reviewer requirements when a DRC becomes Acting HoD. Do not use an exceptional unresolved case to halt unrelated implementation. Preserve it in a restricted, understandable state without inventing authorization. Document every deviation and rationale.

## 2. Technology and environment

Mandatory: native operating-system processes; no Docker, Docker Compose, Dockerfile, containers, Testcontainers, Python application/framework/migration/maintenance scripts, Kubernetes, Kafka, microservices, mandatory Redis, per-department databases, SQLite/in-memory operational persistence, mock production authentication, browser storage as institutional source of truth, or excessive operational seed data. Local approved machine, not public deployment, not final hosting selection, not desktop executable packaging. Default localhost; optional explicitly configured LAN, HTTPS guidance, and optional native service management. Backend may serve built frontend on same origin.

Baseline: Node.js 24 LTS, strict TypeScript, React 19, Vite stable compatible release, React Router 7, Fastify 5, PostgreSQL, node-postgres pg 8.x, versioned SQL migrations with reliable native runner, Zod, TanStack Query 5, React Hook Form, maintained OIDC client, Tailwind CSS with custom tokens, Radix or equivalent accessible primitives, Lucide React, Recharts or equivalent, Vitest, real PostgreSQL integration tests, Playwright, axe-core, Pino structured logs, npm workspaces and committed lockfile, Git, OpenAPI. Verify stable compatible versions and record actual versions. Prisma hosting does not require Prisma ORM. Use explicit parameterized SQL for transaction-critical paths; no abstraction that prevents correct locking. Major substitutions require concrete justification. Official references: https://nodejs.org/en/about/previous-releases ; https://fastify.dev/docs/latest/ ; https://developers.google.com/identity/openid-connect/openid-connect ; https://www.prisma.io/docs/postgres/database/connecting-to-your-database .

Real hosted PostgreSQL is authorized for application persistence. Owner supplies `DATABASE_URL` privately (through private environment configuration); never commit, log, print, embed in browser, or put actual secret in documentation. Previously shared credentials should be rotated before institutional use. No disabling TLS verification. Before migrations: check connectivity, server version, namespaces/tables/migration history read-only, identify existing AKUS and unrelated data, privileges, backup/recovery, migration plan, non-destructive application and verification, record IDs/checksums. Prefer `akus` schema where supported. Never drop/reset database, unrelated schemas, truncate all tables, reset migration history, or overwrite existing records. Separate isolated real PostgreSQL test database; test runners refuse operational target. An isolated authorized schema may be used only after confirming isolation/cleanup. Minimal initialization: roles, permissions, configuration, migration/reference structures, explicitly authorized initial setup and isolated small test fixtures. Do not fabricate faculty, departments, scores, certificates, approvals, Google users, histories, charts. Real empty states and Admin setup instead.

## 3. Durable interruption and resume protocol

Before major implementation, persist complete master specification, decisions, task state and checkpoints in repository; do not rely on chat context. Exact recovery of unpersisted reasoning is impossible; resume from last durable verified operation. Create/maintain:

- `AGENTS.md`, `README.md`
- `docs/MASTER_SPECIFICATION.md`, `IMPLEMENTATION_PLAN.md`, `REQUIREMENTS_TRACEABILITY.md`, `POLICY_REGISTER.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `API_CONTRACT.md`, `UI_UX_SPECIFICATION.md`, `EDGE_CASE_REGISTER.md`, `IMPLEMENTATION_PROGRESS.md`, `CURRENT_STATE.md`, `RESUME_INSTRUCTIONS.md`, `DECISION_LOG.md`, `TEST_MATRIX.md`, `TEST_RESULTS.md`, `KNOWN_ISSUES.md`, `RELEASE_CHECKLIST.md`, `OPERATIONS_RUNBOOK.md`, `CHANGELOG.md`, `docs/checkpoints/README.md` and numbered checkpoints.
- `.agent/implementation-state.json`, `task-registry.json`, `latest-checkpoint.json`.

Task records: taskId, title, requirementIds, dependencies, status, affectedFiles, migrationIds, acceptanceCriteria, completedTests, failedTests, blockers, lastCheckpoint, nextAction. Statuses NOT_STARTED, IN_PROGRESS, IMPLEMENTED, VERIFICATION_PENDING, VERIFIED, BLOCKED, FAILED. Only VERIFIED means tested criteria passed. Checkpoint before significant phase, before DB changes/destructive actions, after migrations/workflows/defects/tests, before ending session, before architecture changes. Record ID, timestamp, phase, task, branch, commit, working tree, completed/incomplete work, actual migration status, tests and results, failures, blockers, design decisions, exact next action and files to inspect. No secrets or private institutional data. Atomic replacement of manifests where practical; small reviewable commits when authorized, never discard user changes.

On resume read AGENTS, master, policy register, state, plan, task registry and checkpoint; inspect Git, source, migrations and tests; identify first incomplete action; do not regenerate finished work. Interrupted migration: inspect actual schema and migration ledger/checksums, verify transaction commitment and incomplete nontransactional work; recover before rerun; update checkpoint. Actual repository/database/tests outrank optimistic progress notes. Implement native `npm run resume:status` (phase, checkpoint, Git, outstanding tasks, blockers, migration status, next action), `verify`, `db:status`, `db:migrate`, `test`, `test:integration`, `test:e2e`, `build`. Use TypeScript/JS/shell. See bundled START and RESUME prompts.

## 4. Product overview

AKUS manages faculty academic development, initially NPTEL participation, approvals, quota, examinations, certificates, annual completion and subject Silver. It solves manual course registration, repeats, departmental limits, unclear approvals, inconsistent verification, missed deadlines, inaccurate teaching coverage, lost history, changing authorities and spreadsheet dependence. Faculty independently discover courses; institutional staff manage official records; departments act independently; Principal observes all. Preserve academic-year data and future extension foundations for Technical Talks and External Events (only future landing placeholders, no fabricated functionality). Not a course delivery platform, LMS, student ERP, exam administration/automatic external enrollment, general HR/payroll or public marketplace. Faculty learn, enroll and take exams externally. AKUS governs institutional recognition.

## 5. Controlling policy register

### Identity and authority (ID-01–14)
One permanent staff identity; official employee ID; email not primary key; Google authenticates, AKUS authorizes. Official employment, departments, teaching assignments from authorized institutional records. Effective-dated appointments; DRC retains Faculty duties; HoD and DRC are different people exercising authorities, never simultaneous DRC and HoD/Acting HoD authority. No self-approval. Admin grants no academic authority; Principal global visibility is not blanket write authority. Only Faculty and DRC ordinarily have mandatory NPTEL duties, not HoD/Principal/Admin in those capacities. A promoted HoD retains existing obligations, no new mandatory ones while exempt (architectural default).

### Course rules (CR-01–14)
Faculty introduces supported course URL; automatic provider metadata; no manual HoD catalogue registration; canonical title identity independent from offering ID. Repeat detection uses exact normalized title, not semester course ID or fuzzy matches. Any previous valid verified certificate (even below Silver) blocks repeat. Failed/uncertified attempt may be retried if outcome verified, previous unknown outcome blocks; no active duplicate canonical attempt. Provider/academic eligibility, science/engineering relevance, priority to teaching-subject requirements; after satisfying relevant obligations, other academically relevant departmental courses may be approved. Emerging MOOCs must meet Silver requirement. Special emerging exception authority remains narrow unresolved policy; no invented override.

### Quotas (QT-01–16)
Independent department × exact offering quota; originating academic year recorded. HoD establishes default capacity, automatically inherited on first encounter; offering-specific adjustments. No per-course manual publication if default exists, no topic pools. Draft none; successful submit holds seat; pending DRC/HoD retains; final approval confirms existing seat; application rejection releases; approved failed/expired/completed participation remains counted. Lowering limit below occupancy allowed; no eviction; new submissions blocked at/above maximum. Origin quota stays after transfer; historical consumption reproducible. Certificate rejection is not application rejection and does not release seat.

### Application decisions (AP-01–13)
Faculty submits → DRC Head or HoD approves or rejects with reason; the first approval completes the decision and the other is informed (owner decision, 30 December 2026; it replaces DRC recommendation followed by HoD final approval). DRC's own application goes to the HoD alone. Either authorized reviewer can manually reject accepted application afterwards, within scope, reason and audit. Withdrawal, prior-outcome, integrity and separation cases reach both in the same way: one decision settles the case and the other is informed; a withdrawal seat decision or confirmed prior outcome can be corrected later by either. Only the HoD sets seat limits. Acting HoD can decide or reject cases they previously reviewed as DRC; no new independent reviewer requirement, no self-approval, preserve original role on decisions. External enrollment before AKUS submission permitted if quota and eligibility satisfied; external enrollment guarantees no institutional approval. Multiple distinct simultaneous applications permitted; no duplicate active normalized course.

### Annual requirements (AY-01–14)
July 1–June 30. Every eligible Faculty/DRC receives full annual obligation even joining on June 30; no prorating. One eligible course ≥12 weeks OR two distinct exactly 4-week courses, valid verified certificates. Eight-week courses not annual-eligible, no arbitrary sum of durations. Authorized buffer allows completion after June 30 and credit remains original academic year; one certificate cannot count in two annual years. Year selector only employment-eligible/authorized historical years; no reset at rollover.

### Deadlines (DL-01–10)
One authoritative completion deadline = academic-year end plus authorized buffer, covers exam, earning certificate and upload. Each extension requires faculty request, reason and recorded authorized DRC or HoD decision. No late extensions. Architectural default: request AND decision before existing expiry; pending does not extend. Missing exam date = not announced; no fabricated date, no automatic extension. Approved expired course retains quota. Manual correction cannot backdate or bypass deadline. Timely evidence may be verified after deadline; provider delay requires timely request.

### Certificates (CF-01–12)
PDF plus official certificate verification URL or QR-derived link. Either DRC or HoD may verify; first successful approval completes ordinary review; no second approval. Either authorized reviewer may manually reject an accepted certificate; no additional dispute/reversal-request workflow. Preserve original evidence, decisions, timestamps and correction reason. No faculty self-service resubmission after expiry; authorized manual correction instead of elaborate resubmission workflow. No late extension through correction. Newly presented late evidence without a legitimate timely basis must not receive unrestricted recognition.

### Silver (SL-01–11)
Official teaching assignment creates independent canonical subject obligation; relevant genuine Silver-eligible certificate with ≥75%; two calendar years from first official effective assignment; repeated teaching does not reset; reassignment away does not erase. One verified certificate can satisfy several explicitly reviewed relevant subject mappings AND annual obligation simultaneously. Invalidating certificate reassesses every affected credit; invalid mapping only affects relevant obligation. Subject timeliness uses actual qualifying exam date (not certificate issue/verification date) per preceding master specification; subject clock independent from annual buffer. If institutional authority disputes historical certificate/subject timing eligibility, do not invent permission.

## 6. Roles and access

Faculty: personal dashboard, discover/import courses, drafts, apply, monitor DRC/HoD, external enrollment/exams, deadlines, extensions, certificate upload, annual and subject obligations, historical years, profile/preferences and correction requests. DRC: same personal faculty workspace plus departmental review (approve/reject with reason, academic relevance; owner decision of 30 December 2026: this is sufficient without the HoD), special cases, faculty monitoring, certificates, manual correction/rejection, extension decisions, profile recommendations, reports. HoD: the same decisions, DRC own cases, default/offering quotas, academic decisions, monitoring, certificates, extensions, reports, profile recommendations; existing personal cases only when retained from prior role. Principal: institution-wide read/oversight, department comparison, application/quota/certificate/compliance/risk/historical reports, authorized drilldowns; no blanket mutation. Admin: setup, roster, departments, years, teaching, employment/transfer, roles/delegations, onboarding/identity link, CSV/XLSX, corrections, audit, provider health, reconciliation and configuration; no academic approval merely by Admin grant.

Authorize every action by current employment, effective appointment/delegation, action, department, record ownership and state, no self-approval and historical access boundaries. Combined Admin+HoD grant does not extend HoD academic scope; no self-grant privilege. Record actor, role, appointment/delegation, department, decision time, target, reason and old/new state. Frontend hiding, stale session role, email suffix and URL are not authorization. Read-only originating HoD access is limited to the transferred historical case.

## 7. Architecture and project structure

React → typed HTTP client → Fastify authentication/authorization → application services → domain policy/repositories → PostgreSQL transaction coordinator. Integrations: Google OIDC, NPTEL/SWAYAM, official certificate links. Infrastructure: private evidence, lightweight durable scheduler, notifications, backup/recovery, structured logging. Domains: institutional core (staff, employment, department, AY, teaching, roles), auth (external identities, sessions), course registry (canonical/offering/version), quota (policy/pool/reservation/revisions), applications (draft/review/decisions), participation (external enrollment/exam/outcome), certificates (PDF/link/version/review), deadlines/extensions, compliance (annual/subject/credits), reports/audit, imports/corrections and infrastructure. Route handlers authenticate/validate/establish context/invoke service; service coordinates business rules/transaction/audit; repository parameterized persistence in caller transaction; no giant handlers, circular domain dependencies or uncontrolled cross-domain writes. PostgreSQL sufficient for sessions, jobs, locks, idempotency, outbox, notifications; small connection pool.

Recommended repository:
```
AGENTS.md README.md package.json package-lock.json tsconfig.base.json eslint.config.js .env.example .gitignore .node-version
apps/web/src/{app/{router,providers,layouts,guards},features/{auth,home,faculty,nptel,drc,hod,principal,admin,compliance,certificates,extensions,notifications,settings,technical-talks,external-events},components/{ui,navigation,forms,tables,charts,feedback,evidence},lib/{api,dates,validation,permissions},hooks,styles,main.tsx}
apps/api/src/{app.ts,server.ts,config,plugins,middleware,modules/{auth,identity,employment,departments,academic-years,teaching,authority,imports,courses,quotas,applications,participation,certificates,deadlines,extensions,compliance,reports,notifications,corrections,audit},infrastructure/{database,evidence-storage,google,swayam,scheduler,logging,security},shared}
packages/{contracts,domain-types,configuration}
database/{migrations,reference-data,queries,test-fixtures}
scripts/{setup,database,bootstrap-admin,backup,restore,resume}
tests/{unit,integration,concurrency,security,contracts,e2e}
docs/ .agent/
```
Module files as appropriate: routes, schemas, service, repository, policy, types, errors, tests. Avoid empty structure for its own sake. Shared typed contracts, clear naming, exact lockfile, strict lint/typecheck.

## 8. Database design

UUID PKs/FKs, explicit unique and check constraints, indexed relationships, append-only decisions, effective dating, versions, parameterized SQL, UTC timestamptz for recorded events and `date` for calendar dates; institutional timezone Asia/Kolkata. Preserve source precision; never fabricate event time. Score numeric(5,2), duration/quota/version integer, payload/audit jsonb, file size bigint, hash fixed-format text/binary, official identifiers text. Below lists core fields; implement all relevant fields and constraints, adapt names with traceability.

### Institutional tables
- `institutions`: id, name, code, official_domain, timezone, status, created_at, updated_at.
- `departments`: id, institution_id, department_code, department_name, description, status, effective_from/to, created_at/by, version; unique institutional code, archive referenced records.
- `staff_members`: id, institution_id, employee_id, official_full_name, preferred_display_name, designation, official_email, normalized_official_email, employment_status, profile_status, created_at/by, updated_at, version; permanent identity, unique official identifiers.
- `staff_contact_history`: id, staff_id, email, effective_from/to, recorded_at/by, reason.
- `employment_periods`: id, staff_id, joining_date, separation_date, employment_type, status, source_reference, recorded_at/by, version; no contradictory overlaps.
- `department_assignments`: id, staff_id, employment_period_id, department_id, effective_from/to, source_reference, recorded_at/by, version.
- `academic_years`: id, institution_id, label, start_date, end_date, status, activated_at, created_at/by, version; unique, July–June, no overlap.
- `academic_terms`: id, academic_year_id, term_name/code, start/end_date, status.
- `canonical_subjects`: id, institution_id, subject_code/name, normalized_subject_name, description, status, created_at, version.
- `subject_aliases`: id, canonical_subject_id, alias, normalized_alias, source_reference; no automatic merge of distinct subjects.
- `teaching_assignments`: id, staff_id, employment_period_id, department_id, canonical_subject_id, academic_year_id, academic_term_id, programme, effective_from/to, source_reference, recorded_at/by, status, version.
- `faculty_profile_details`: staff_id, qualifications, specialization, research_interests, teaching_skills, optional_contact_fields, preferences, updated_at; separate self-declared from official.

### Authority and auth
- `roles` (id, role_code, role_name, description), `permissions`, `role_permissions`: FACULTY, DRC_HEAD, HOD, PRINCIPAL, ADMIN; action-specific permissions.
- `role_appointments`: id, staff_id, role_id, department_id, effective_from/to, appointment_type, source_reference, appointed_by, recorded_at, status, version; enforce active employment, scope, no overlapping incompatible authority.
- `authority_delegations`: id, department_id, delegating_appointment_id, delegate_staff_id, effective_from/to, permission_scope, reason, source_reference, created_by, status, revoked_at.
- `external_identities`: id, staff_id, provider, issuer, provider_subject, verified_email_at_binding, hosted_domain, bound_at/by, status, last_verified_at; unique provider/issuer/subject.
- `sessions`: id, staff_id, session_token_hash, created_at, last_seen_at, expires_at, revoked_at, authentication_context.
- `authentication_events`: id, staff_id nullable, event_type, occurred_at, request_id, safe_failure_reason; no tokens.

### Course registry
- `course_providers`: id, provider_code/name, allowed_host_configuration, status.
- `canonical_courses`: id, normalized_title, display_title, description, academic_classification, created_at, updated_at, status, version; normalized-title identity.
- `course_offerings`: id, canonical_course_id, provider_id, external_course_id, course_url, provider_preview_url, display_title, duration_weeks, instructor_information, offering_institution, enrollment_start/end_date, course_start/end_date, scheduled_exam_date nullable, exam_registration_deadline, exam_date_precision, course_status, latest_metadata_version_id, first_discovered_by, created_at, updated_at, version; unique provider+external ID.
- `course_metadata_versions`: id, course_offering_id, version_number, retrieved_at, source_url, raw_provider_payload, normalized_metadata, payload_hash, retrieval_status, change_summary.
- `course_subject_mappings`: id, canonical_course_id, canonical_subject_id, department_id nullable, mapping_status/reason, reviewed_by/at, version; relevance, not quota.

### Quotas
- `department_quota_policies`: id, department_id, academic_year_id, default_seat_limit, effective_from/to, created_by/at, reason, version.
- `department_offering_quotas`: id, department_id, course_offering_id, origin_academic_year_id, source_default_policy_id, configured_limit, status, created_at/by, updated_at, version; unique exact department+offering; no extra pool just because exam crosses year.
- `quota_revisions`: id, quota_id, previous_limit, new_limit, reason, changed_by, appointment_id, changed_at.
- `quota_reservations`: id, quota_id, application_id unique, staff_id, origin_department_id, origin_academic_year_id, state HELD/CONFIRMED/CONSUMED/RELEASED, held_at, confirmed_at, consumed_at, released_at, release_reason, version; count HELD+CONFIRMED+CONSUMED.
- `quota_events`: id, quota_id, reservation_id, application_id, event_type, previous_state, new_state, actor_id, occurred_at, reason.

### Applications/participation
- `nptel_applications`: id, staff_id, employment_period_id, course_offering_id, canonical_course_id, normalized_title_at_submission, origin_department_id, current_responsible_department_id, academic_year_id, annual_obligation_id nullable, metadata_version_at_submission, application_type, application_status, academic_purpose, faculty_reason, submitted_at, final_decision_at, created_at, updated_at, version. States DRAFT, PENDING_DRC_REVIEW, PENDING_HOD_REVIEW, APPROVED, REJECTED, WITHDRAWN, CLOSED_SEPARATION, INTEGRITY_REVIEW. Enforce duplicate active canonical attempt constraints.
- `application_review_tasks`: id, application_id, required_authority, responsible_department_id, assigned_appointment_id nullable, status, created_at, completed_at, reassigned_at, version.
- `application_decisions`: id, application_id, review_task_id nullable, decision_type, actor_id, actor_role, actor_appointment_id, actor_department_id, delegation_id nullable, reason, previous_status, new_status, decided_at. Immutable.
- `application_subject_proposals`: id, application_id, canonical_subject_id, proposed_by, reason, review_status; `application_events` for transitions/context.
- `course_participations`: id, application_id, enrollment_status, external_enrollment_date, enrollment_verified_at/by, course_participation_status, exam_registration_status, actual_exam_date, exam_date_precision, exam_status, score_sharing_status, outcome_status, updated_at, version. Enrollment states NOT_RECORDED, DECLARED, EVIDENCE_SUBMITTED, VERIFIED, WITHDRAWN; exam states NOT_ANNOUNCED, SCHEDULED, REGISTRATION_PENDING, REGISTERED, COMPLETED, NOT_ATTENDED, FAILED, OUTCOME_PENDING. Evidence-based only.
- `participation_evidence`: link enrollment, exam registration, results, reschedules, documents.

### Deadline and evidence
- `completion_deadlines`: id, application_id, annual_obligation_id, academic_year_id, original_year_end, initial_buffer_configuration, effective_deadline_date/at, deadline_version, status, created_at, updated_at. One authoritative completion clock per participation; two 4-week courses can each have applicable authorized deadline, annual summary derived, not a competing clock.
- `extension_requests`: id, staff_id, application_id, annual_obligation_id, deadline_id, previous_deadline, requested_deadline, reason, status PENDING/APPROVED/REJECTED/EXPIRED_UNDECIDED, requested_at, decided_at, version.
- `extension_decisions`: id, extension_request_id, actor_id/role, appointment_id, decision, reason, previous_deadline, authorized_deadline, decided_at.
- `evidence_files`: id, owner_staff_id, uploaded_by, storage_key, original_filename, safe_content_type, file_size, sha256_hash, scan_status, uploaded_at, status.
- `certificate_submissions`: id, application_id, staff_id, evidence_file_id, verification_url, qr_verification_url nullable, certificate_identifier nullable, holder_name, certificate_course_title, final_score, certificate_classification, actual_exam_date, certificate_issue_date, submitted_at, submission_status, current_version.
- `certificate_versions`: id, certificate_submission_id, version_number, evidence_file_id, verification_url, certificate_metadata, created_by/at, change_reason.
- `certificate_verification_decisions`: id, certificate_submission_id, certificate_version_id, decision, actor_id, actor_role, actor_appointment_id, actor_department_id, verification_method, name_match_confirmed, course_match_confirmed, authenticity_confirmed, score_confirmed, timeliness_confirmed, score_sharing_assessment, reason, decided_at. Certificate states PENDING_VERIFICATION, VERIFIED, REJECTED, VERIFICATION_REVERSED.
- `certificate_subject_mappings`: id, certificate_submission_id, canonical_subject_id, subject_obligation_id, reviewed_by/at, academic_relevance_reason, mapping_status; many-to-many.

### Compliance
- `annual_obligations`: id, staff_id, academic_year_id, employment_period_id nullable, eligibility_start_date, requirement_version, status, established_at, fulfilled_at nullable, last_reconciled_at, version; unique person+year.
- `annual_compliance_credits`: id, annual_obligation_id, certificate_submission_id, course_duration_weeks, credit_pathway, credit_status, recognized_at, revoked_at, reason; one certificate cannot provide annual credit across years.
- `subject_obligations`: id, staff_id, employment_period_id, canonical_subject_id, first_teaching_assignment_id, obligation_start_date, two_year_deadline, status, closed_at nullable, status_at_separation nullable, last_reconciled_at, version; unique per applicable employment episode and subject.
- `subject_compliance_credits`: id, subject_obligation_id, certificate_submission_id, certificate_subject_mapping_id, actual_exam_date, timeliness_status, credit_status, recognized_at, revoked_at.
- `compliance_assessments`: historical calculations and policy/evidence versions.

### Administration and operations
`import_batches`, `import_rows`, `import_validation_results`, `profile_change_requests`, `profile_change_decisions`, `identity_link_corrections`, `prior_course_outcome_reviews`, `integrity_reviews`, `institution_settings`, `policy_versions`, `notifications`, `notification_deliveries`, `idempotency_records`, `migration_history`, `report_snapshots`.
`audit_events`: id, event_type, actor_id/role/appointment_id, department_id, resource_type/id, occurred_at, effective_at nullable, request_id, previous_state, new_state, reason, policy_version. Protect against ordinary update/delete; no secrets.
`work_items`: id, job_type, resource_id, idempotency_key, status, available_at, attempt_count, maximum_attempts, locked_at, completed_at, last_safe_error, created_at.

Index employee ID, normalized email, active employment, effective department/role, external identity issuer+subject, external offering, normalized title, department+offering quotas, counted reservations, faculty+AY applications, pending department tasks, active deadlines, pending certificates, annual and subject obligations, unread notifications, available work, audit resource/time. Inspect plans where useful; avoid pointless indexes.

## 9. Google authentication and onboarding

Real Google OIDC, domain cmrit.ac.in. No public self-registration or default passwords. Authorized roster exists first. Authorization-code flow with state, nonce, PKCE where applicable, issuer/audience/signature/expiry, verified email and hosted domain `hd`, stable `sub` identity. Scope openid email profile only. First login resolves exactly one active approved roster record and binds subject; missing, ambiguous, inactive, conflicting identity or wrong domain denied with provisioning screen; no name-based merge or automatic new staff. Server-side opaque hashed sessions, HttpOnly, SameSite, Secure in HTTPS, CSRF protection, expiration/renewal/rotation/revocation; recheck current authority. No tokens in localStorage. Email changes preserve permanent identity; new Google account requires authorized rebind, no auto merge. Native one-time Admin bootstrap CLI requiring actual authorized institutional identity, audit, prevent arbitrary repeats. Google Cloud instructions: authorized project, consent application, OAuth web client, redirect URIs, institutional access restrictions, credentials supplied securely, actual login test. Other real account-holders must participate; no claims of live login without evidence. Missing credentials are external blockers, not excuse for mock operational authentication.

## 10. Admin and authoritative records

Comprehensive Admin control centre: setup readiness, staff directory/add/detail, employment/department history, teaching/subjects, academic years, role appointments/delegation, provisioning, CSV/XLSX, corrections, institution settings, integration health, audit/reconciliation, notifications, operational/backup status. Manual creation: employee ID, official name/email, designation, department, joining date, status, appointments, teaching allocation; optional qualifications/specialization/research interests/skills/appropriate contacts; avoid unnecessary sensitive fields.

CSV/XLSX import for roster, reference/departments, teaching allocations and authorized role appointments. Upload→parse→validate→preview→resolve→explicit confirm→transactional commit→reconcile obligations→results. States UPLOADED, PARSED, VALIDATED, VALIDATION_FAILED, AWAITING_CONFIRMATION, COMMITTING, COMMITTED, COMMIT_FAILED. Validate IDs/emails/duplicates, department/subject existence, dates, appointment conflicts/overlap, employment, field mappings, existing records. Preview total/valid/invalid/new/updated/unchanged/blocking conflicts/affected obligations. Default all-or-nothing; revalidate commit, idempotent imports, source/batch/file hash/row results/actor/time/audit. Reject unsafe files; protect CSV export formula injection.

Settings: personal preferences and self-declared interests editable; official name/employee ID/department/designation/email/employment/teaching changes by request. Faculty submits→DRC Head or HoD reviews applicable departmental correction→Admin updates authoritative record→faculty receives outcome. Administrative-only corrections may be direct by authorized Admin. Preserve old/new/effective date/source/reason. Academic years: prepare/activate, prior years, initial buffer configuration, readiness, unresolved historical obligations. Departments: create/edit/archive, history, people and authorities; no destructive delete referenced department/subject.

## 11. Academic-year lifecycle

July 1–June 30; PLANNED/ACTIVE/ENDED/ARCHIVED; no hardcoded current year. New year activation creates one full annual obligation for each eligible person, defaults UI to new year, leaves historical records/quotas/buffers and independent subject clocks. Ended does not mean all actions blocked. Missing next-year configuration: alert Admin, continue historical and valid prior-year actions, block ambiguous new submissions; never silently write to old year. Selector in shared top header defaults current eligible year, lists only authorized employment years (joining Aug 2025 → 2025–26 and 2026–27, not 2024–25), supports reload/deep links/back/forward, identifies historical context; not a permission grant. Upload in historical year attaches to existing eligible approved application within buffer, not arbitrary year. Rejoining uses employment intervals. Mid-year/full target including June 30; first login not trigger of duty.

## 12. Course discovery and provider integration

Catalogue search, import by URL, preview, eligibility, application. Example preview `https://onlinecourses.swayam2.ac.in/e-learning/preview/nos26_ge19`, metadata `https://onlinecourses.swayam2.ac.in/e-learning/api/coursepreview?course_id=nos26_ge19`. Example illustrates API only, not necessarily an eligible NPTEL science/engineering course. Inspect actual NPTEL/SWAYAM supported URL/response formats; never assume all SWAYAM is NPTEL or invent fields. Adapter validates URL, extracts provider/offering ID, constructs allowlisted HTTPS endpoint, normalizes title, description, duration, instructors, institution, categories, syllabus, enrollment/start/end/exam/registration dates, certification criteria and links where available. Keep raw/versioned metadata and source. Unknown date distinct from invalid; missing essential eligibility data blocks submit but allows draft. Existing registry reuse, new provider fetch before DB transaction. Basic timeout, bounded transient retry, response-size and redirect validation, SSRF protections (allowlist host/path, no arbitrary internal address or embedded credential). Preserve local data when provider fails; explicit refresh, optional lightweight refresh; no distributed caching needed for five users. Unique provider+offering prevents simultaneous duplicate import. Material metadata changes preserve submission/decision version and flag reassessment; no silent invalidation.

## 13. Repeat course prevention

Normalize title consistently server-side with Unicode canonical normalization, case normalization, trim and collapse whitespace; preserve meaningful wording and punctuation. Cloud Computing / CLOUD COMPUTING / Cloud  Computing → cloud computing. Advanced Cloud Computing different. Semester IDs noc25_cs10 vs noc26_cs10 identify offerings, not repeat identity. Exact match on prior valid certificate blocks repeat, including valid below-Silver; no fuzzy automatic rejection. Similar/renamed/same-title distinct courses may need authorized identity correction with audit; no faculty rename bypass. Prior rejected/withdrawn (eligible under applicable withdrawal policy)/verified failed or no certificate may permit new application; pending/unverified outcomes block until verified. Historical genuine pre-AKUS certificates count for lifetime repeat prevention after authorized verification; historical annual recognition not automatic. No duplicate active canonical attempt, multiple different courses allowed.

## 14. Quota operations

HoD sets effective department+AY default; first encountered exact offering automatically establishes independent department quota. Missing default allows discovery/draft, blocks submit. Existing offering limit not rewritten silently on default change; explicit offering adjustment. Display max, occupied, held/confirmed/consumed, available, over-capacity, faculty allocation and revisions. Capacity = max(0, limit-counted). Submission holds exactly one seat; final approval confirms; rejection releases; failed/expired/certificate-rejected participation retains quota. Completed seat stays consumed. Reduce 5 occupied to limit 3: occupancy 5, availability 0, over by 2, no evictions/rejections, block new until occupied < limit. Reconciliation counts authoritative reservation rows; correct cached derived counters, never delete seats to match limit. Transaction: validate employment/year/eligibility/no duplicate/prior certification, lock quota, count, reserve/create app and first task, audit/outbox, commit together. No external network call in lock. Idempotent double-click/retry. Transfer retains origin pool and AY; no new destination seat. HoD alone may change applicable quota under current scope.

## 15. Application workflow

Dedicated pages: select/import course; eligibility (department, year, history, repeat, duration, availability, subject obligations/mappings); participation info (purpose, relevance, emerging classification, external enrollment/evidence, faculty reason, score-sharing acknowledgment); review/submit (course, year, quota, route, deadline, warnings), save draft. Faculty→DRC Head or HoD approve/reject with reason, one approval is final (owner decision, 30 December 2026). DRC personal→HoD directly, no DRC self-review. DRC/HoD may manually reject accepted application with reason and audit, release correct origin seat atomically, reassess dependent credits if needed. No extra independent reviewer when former DRC becomes Acting HoD. External enrollment before AKUS allowed: evidence and all eligibility plus current quota; if full block application without phantom seat, explain no institutional entitlement. Distinct simultaneous applications including two 4-week allowed. No substituting approved offering URL. Voluntary withdrawal distinct from rejection: pre-enrollment/pre-commencement can release; enrolled before commencement DRC Head or HoD assesses release; after commencement ordinarily retain quota, even if not enrolled; ordinary rejection releases; separation-specific exceptions below. New eligible attempt gets new identity, not rewriting old record.

## 16. Participation, examination and evidence

Approved course tracking: official link, exact offering/duration, approval timeline, enrollment status/date/evidence, course start/end, registration deadline/status, scheduled/actual exam, completion deadline, certificate and countdowns, original AY. External enrollment, registration, exam, outcome, reschedule evidence; no fabricated attendance or progress. Null exam → “Examination date not announced”; not Jan 1970/invalid date/zero countdown. If announced beyond completion deadline, warn and allow timely extension request; never auto extend. Countdown for known enrollment, registration, exam, completion and Silver deadlines; due today/overdue/unavailable; server enforces. Faculty must answer Yes to sharing scores with college on provider exam form; show requirement, capture acknowledgment/evidence, reviewer assesses actual compliance; do not pretend provider reveals selection. Genuine certificate validity separate from score-sharing compliance.

## 17. One deadline and extensions

Persist one completion clock covering exam, earning certificate and upload. AY end + authorized buffer; consistent documented calendar-month convention; show exact resulting date. Record individual exam, certificate issue, upload, verification times for provenance, not competing deadlines. Example 2026–27, exam Aug 2027, upload Sep 2027 within authorized buffer → credit 2026–27, never both years. Faculty extension page shows current deadline, remaining time, history, course/year, requested date, reason, optional evidence. DRC OR HoD may approve (including justified alternate date) or reject; one decision, old/new date, actor, role, reason and timestamps. Both request and approval before expiry; pending at expiry not automatic extension, expired undecided. No late/backdated extension. Timely upload verified later accepted if valid; UI “Submitted on time — Verification pending”; do not penalize processing delay. Provider delays need timely extension request. Expiry without valid timely evidence leaves approved seat consumed and annual unsatisfied unless other credits fulfill; block ordinary upload/extensions.

## 18. Certificates

PDF and official verification URL/QR (e.g. `https://archive.nptel.ac.in/noc/Ecertificate/...`), holder name, course, final score, classification, identifier when available, actual exam date and issue date, actual upload time. Validate actual official host/path formats, not arbitrary links. Drag/drop/file picker, progress, file size/type/content checks, safe filename, private storage/hash, native malware scanning integration and real scan status; initial configurable limit 10 MB. Authorized preview/download only. Extract QR where possible, manual link allowed; one-click “Open official verification” for reviewer. Upload/link is not proof. Review shows PDF/link, staff identity, approved offering, metadata, exam, deadline, submitted date, score/classification, proposed mappings, history; confirm authenticity, name, course, score, classification, timeliness, relevance, other requirements. First DRC OR HoD approval succeeds and closes ordinary review; concurrent second sees already verified; no mandatory second approval or duplicate credits. Either authorized reviewer can manually reject accepted certificate after communication, no separate dispute workflow. Record reason, previous decision, actual actor/time, affected credits. Certificate rejection not application rejection, no quota release. Manual correction of score transcription/title/link/classification/mapping/legitimate evidence creates new version; no deletion/backdating/late deadline bypass. Faculty no self-service after expiry, use reviewer correction instead of complex resubmission. Duplicate detection certificate ID/link/hash/holder/course; hash alone insufficient. Never use another faculty's certificate.

## 19. Annual and subject compliance engines

Annual: one valid eligible ≥12-week course OR two distinct valid exactly four-week courses associated with same annual obligation. One 4-week = 50%, two = 100%, 12+ = 100%; eight-week alone or two eight-week or eight+four never qualifies by summed duration. A genuine valid certificate below 75% may satisfy annual duration if other requirements fulfilled; not Silver. Emerging MOOCs require Silver. Do not lock faculty permanently into one pathway; evaluate all valid credits and retain additional achievements. Do not count one certificate twice or in two annual years. Recalculate on verification/rejection/reversal/metadata correction/application invalidation/eligibility correction; preserve alternative qualifying evidence. Statuses as needed NOT_STARTED, IN_PROGRESS, PARTIALLY_SATISFIED, VERIFICATION_PENDING, SATISFIED, EXTENSION_ACTIVE, OVERDUE, UNSATISFIED, CLOSED_HISTORICAL; show separate flags where independent. Verified completion percentage differs from course duration elapsed and approval progress.

Silver: independent obligation for each canonical teaching subject, first official effective assignment + two calendar years; not import/login/application/AY start. Repeat teaching does not reset; ceasing subject does not erase; genuine erroneous assignment correction may trigger audited reassessment. Genuine certificate ≥75% and eligible Silver classification, explicit academic relevance mapping and timing. One certificate can map to many subjects (e.g. Programming, Data Structures and Algorithms using Python → Data Structures, Algorithms, Python Programming) and also annual. Subject timeliness per preceding master: actual qualifying exam date, not later issue/verification date; independent of annual buffer. Exam July 20 before Aug 1 deadline, certificate Aug 15 and verified Aug 20 may retrospectively establish timely subject credit if eligible. Do not count scheduled date as success. Existing relevant verified certificate may be evaluated for newly assigned subject without forced repeat; unclear cross-employment/pre-employment recognition requires review. Review shows current taught subjects, outstanding historical obligations, fulfilled subjects, deadlines and proposed mappings; prioritize these before other department-relevant courses. Reversal recalculates all affected credits; incorrect individual mapping removes only that credit.

## 20. Transfers, authority transitions, separation

Mid-year transfer: origin department, exact offering quota, original AY stay fixed; current responsible department handles pending approvals, certificate verification and extensions. Origin HoD limited read-only case history, no unrelated new-department access. Draft revalidate current department; pending → destination DRC Head or HoD; approved stays approved with its original decision; pending certificate/extension → destination; completed/rejected history unchanged. Destination rejection releases originating seat; multiple transfers never consume new seats. Store origin/current/quota/decision department separately.

HoD leave: time-boxed delegation with start/end, department, delegate, explicit action scope, reason/source; expires automatically; not permanent role swap, no own cases. DRC becoming Acting HoD suspends/ends overlapping DRC authority; pending DRC work reassigned to replacement or routed to HoD where applicable; prior decisions retain role. Same person may decide as Acting HoD after reviewing as DRC. No extra reviewer requirement. HoD separates: revoke effective authority/session access, preserve history, transfer pending work to new HoD. Institution expects continuous HoD/DRC appointments; defensive gap handling keeps pending and seats held, warns Admin, denies stale reviewer, resumes on valid appointment; no elaborate vacancy system.

Promotion to HoD architectural default: preserve existing annual/Silver obligations, approved applications, seats, certificates and necessary restricted personal pages; no new mandatory obligations while serving as HoD. Existing personal certificate and pending personal application can be reviewed by independent current DRC (one approval, 30 December 2026); without a DRC Head they need a conflict-free authorized delegate, otherwise narrow pending-authority state (no invented Principal override). Return to Faculty: full applicable new annual obligation if not already present and new subject duties; same identity.

Permanent separation: effective date, not notice, ends employment and authority; preserve data and deficiency status at separation; close active subject monitoring, no new post-separation overdue marks. Before enrollment AND commencement: close active application and release. Verified enrollment before commencement: retain until current DRC Head or HoD verifies chronology and closes/releases. After commencement: close affected active participation and release under narrow permanent-separation exception; ordinary expired/failure retains. Do not release already finalized historical achievements merely due to later separation. Same separation/commencement date with unknown ordering: keep counted, DRC Head or HoD chronology review, preserve precision; conservative documented closure only under authorized policy, no fabricated time. Actual exam before separation with valid certificate issued/verified after separation may retrospectively fulfill historical annual and Silver if original participation eligible and applicable deadlines satisfied; preserve as-of separation snapshot; no reactivation/quota reopening. Rejoin: same permanent identity, new employment episode, no lifetime repeat reset, no duties in full nonemployment years; fresh official teaching assignments create applicable episode obligations. Do not treat leave/transfer as separation. Prior failed result corrected to valid after newer same-course application: preserve both histories, formal integrity/repeat review, suspend affected newer recognition while pending, retain quota; conflict-free authority determines validity, credit only if upheld, no double-credit.

## 21. REST API contracts

Use `/api/v1`, typed validation and OpenAPI. Every endpoint checks authentication, authorization, department/ownership, state, version and transaction. Success `{data:{id,status,version}}`; lists `{data:[],pagination:{page,pageSize,total}}`; safe errors `{error:{code,message,requestId,fieldErrors:{}}}`. HTTP 200 read/update, 201 created, 202 accepted durable work, 204 no body, 400 malformed, 401 login, 403 forbidden, 404 unavailable, 409 duplicate/capacity/state/version conflict, 413 size, 415 type, 422 domain validation, 429 abuse, 502 provider, 503 unavailable. No stack traces/SQL in browser. Idempotency key bound to actor/operation/scope/fingerprint/result, exact retries return same result, changed payload conflict; expectedVersion detects stale mutation. Server supplies actor identity/role, not request body. Use multipart for upload.

Endpoint inventory (prefix /api/v1 except Google routes). Implement each action, add equivalent names where documented:
```
GET /auth/google/start, /auth/google/callback (outside /api/v1)
GET /auth/session, /me, /me/permissions, /me/academic-years
POST /auth/logout
GET|POST /departments, /academic-years, /staff, /subjects, /teaching-assignments, /delegations
GET|PATCH /departments/:id, /staff/:id, /subjects/:id
GET /academic-years/:id, /teaching-assignments/:id
POST /academic-years/:id/activate
GET|POST /staff/:id/employment, /staff/:id/appointments
GET /staff/:id/department-history
POST /staff/:id/transfers, /appointments/:id/revoke, /delegations/:id/revoke
POST /teaching-assignments/:id/correct, /teaching-assignments/:id/end
GET|POST /imports
GET /imports/:id, /imports/:id/preview, /imports/:id/results, /imports/:id/errors/export
POST /imports/:id/validate, /imports/:id/commit
GET /courses, /courses/:id, /courses/:id/offerings, /offerings/:id, /offerings/:id/metadata-history, /offerings/:id/eligibility
POST /courses/import-url, /offerings/:id/refresh
GET|PATCH /departments/:id/quota-policy, /offering-quotas/:id
GET /departments/:id/offering-quotas, /offering-quotas/:id/reservations, /offering-quotas/:id/history
POST /offering-quotas/:id/reconcile
GET /applications, /applications/:id, /applications/:id/timeline, /applications/:id/quota, /applications/:id/evidence
POST /applications/drafts, /applications/:id/submit, /applications/:id/decisions, /applications/:id/withdraw
PATCH /applications/:id/draft
GET /applications/:id/participation, /applications/:id/deadline
POST /applications/:id/enrollment-evidence, /applications/:id/exam-evidence, /applications/:id/participation-update
POST /applications/:id/certificates
GET /certificates, /certificates/:id, /certificates/:id/evidence, /certificates/:id/history
POST /certificates/:id/verify, /certificates/:id/reject, /certificates/:id/correct
GET|POST /certificates/:id/subject-mappings
GET /extensions, /extensions/:id, /applications/:id/deadline-history
POST /applications/:id/extensions, /extensions/:id/decision
GET /me/compliance/annual, /me/compliance/annual/:academicYearId, /me/compliance/subjects, /me/compliance/subjects/:id
GET /departments/:id/compliance/annual, /departments/:id/compliance/subjects
GET /institution/compliance/annual, /institution/compliance/subjects
GET|POST /profile-change-requests, /prior-outcome-reviews
GET /profile-change-requests/:id
POST /profile-change-requests/:id/decision, /prior-outcome-reviews/:id/decision
GET /reports/applications, /reports/quotas, /reports/annual-compliance, /reports/subject-compliance, /reports/risks, /reports/audit
POST /reports/exports
GET /notifications, /audit, /audit/resources/:type/:id
POST /notifications/:id/read, /notifications/read-all
GET /admin/operations/status, /admin/operations/work-items
GET /health/live, /health/ready (outside /api/v1)
```
Import URL body `{courseUrl:"https://onlinecourses.swayam2.ac.in/e-learning/preview/example"}` → canonical/offer IDs, metadata, missing warnings, eligibility and applicable capacity. Quota PATCH `{newLimit:3,reason:"Revised departmental capacity",expectedVersion:4}`. Application decision `{decision:"APPROVE",reason:"Relevant to teaching responsibilities",expectedVersion:2}`; server decides valid stage/role and transition. Certificate verification body records real reviewer checklist and subject mappings. Reports use scoped filters, academic year, pagination, no broad export bypass. Health endpoints reveal no secrets/private records.

## 22. UI/UX design system

Professional calm academic institutional application, not generic AI/vibe-coded demo, excessive gradients, giant single-page forms, oversized cards or decorative metrics. Light surfaces, deep navy header, subtle varied contextual palettes. Reference screenshot bundled if available; use as structural inspiration, not pixel-perfect requirement. Shared 64px desktop header: top-left hamburger, AKUS brand, AY selector right, notification bell and account menu. Left sliding collapsible sidebar 260–280px with name/designation/department/avatar or initials and role-aware navigation: Home, NPTEL, Technical Talks, External Events, Notifications, Settings, Help & Support; reviewer/department/admin workspaces clearly separate from personal. Close sidebar to expand content. On mobile drawer overlay traps focus/restores focus, no background keyboard focus. Breadcrumbs, page title, horizontal NPTEL route navigation Overview | Explore | Applications | Compliance | History. Major clicks navigate to distinct addressable pages with browser history and deep links, do not consolidate into giant dashboard. Short confirmations/preferences may use dialogs; complex workflows dedicated pages.

Tokens: header #162C47, canvas #F7F9FC, white surface #FFFFFF, sidebar #EDF2F8, subtle #F3F6FA, selected #D8E5F7, action #1D4ED8 hover #1E40AF, strong #111827, body #243247, secondary #536176, border #DCE3EC, focus #2563EB. Approved #065F46 on #ECFDF5; pending #92400E on #FFFBEB; rejected #991B1B on #FEF2F2; info #1E40AF on #EFF6FF; disabled accessible muted on #F1F4F8. Blue apps, green compliance, lavender activity, amber deadlines, slate history. Status not color alone. Inter or licensed/system sans; H1 28–32, section 20–24, subsection 16–18, body 14–16, table metadata 12–14, captions 12–13px. Base spacing 4px; desktop padding 24–32, mobile 16, content gaps 16–24, rows 44–48, controls ~40 and touch 44, cards 8–12 radius, buttons 6–8. Restrained borders/shadows, not cards everywhere. Functional transitions 150–250ms reduced-motion respected.

Buttons: loading prevents duplicate clicks, no success until server commit, disabled reason, destructive confirmation. Tables search/filter/sort/paginate, row details, keyboard, accessible headings/overflow. Forms labels/errors/required/drafts/unsaved warning/focus. Timelines show historical actor role/department/timestamp/reason. Notifications unread/list/detail/deep link. All pages meaningful loading, empty, error, success, disabled, unauthorized, missing, stale, offline/provider unavailable, expired and concurrent-conflict states. Empty data should stay empty (“No applications for 2026–2027. Explore eligible NPTEL courses…”). 1440/1024/768/390 responsive; no hidden essential mobile actions. WCAG 2.2 AA target: landmarks, heading hierarchy, keyboard focus, contrast, dialog/drawer focus, screen reader announcements, field errors, semantic tables, reduced motion, meaningful controls, zoom/reflow. Real data only.

## 23. Route inventory and page content

Implement distinct pages below; use reusable components and appropriate route naming without arbitrary consolidation. Every listed action works or is disabled with real reason. All routes server-authorized. Public `/login` (branding, institutional Google sign-in only), `/auth/processing`, `/access-denied`, `/not-provisioned`, `/service-unavailable`, `/404`.

Shared `/app/`: `home`, `tasks`, `notifications`, `notifications/:id`, `search`, `settings`, `settings/profile`, `settings/skills`, `settings/preferences`, `settings/requests`, `settings/requests/new`, `settings/requests/:id`, `help`, `help/policies`.

Faculty `/app/nptel/`:
```
overview
explore
explore/import
courses/:id
offerings/:id
applications
applications/drafts
applications/new
applications/:id/eligibility
applications/:id/evidence-entry
applications/:id/review-submit
applications/:id
applications/:id/timeline
applications/:id/quota
applications/:id/evidence
active-courses
active-courses/:id
active-courses/:id/enrollment
active-courses/:id/exam
active-courses/:id/certificate-upload
certificates
certificates/:id
certificates/:id/history
extensions
extensions/new/:applicationId
extensions/:id
compliance
compliance/annual
compliance/annual/:yearId
compliance/subjects
compliance/subjects/:id
prior-attempts
prior-attempts/:id
history
history/:yearId
```
Overview: selected AY, annual progress, subject Silver, active courses, pending approvals, examinations, certificate deadlines, extension status, notifications, links. Explore search/duration/status/category filters, import, existing course list, course detail title/provider/instructor/duration/description/enrollment/exam/quota/repeat/subjects/apply. Application table: course, offering, duration, submitted date, AY, status/stage/detail, search/status/year/duration/pending grouping. Detail separate timeline, quota, evidence. Active course deadlines/countdowns. Certificate upload/status/history. Compliance progress and subject details, prior attempts and historical years. Settings show official profile and separate editable fields/request flow.

DRC `/drc/`:
```
overview
applications
applications/:id
decisions
faculty
faculty/:id
faculty/:id/applications
faculty/:id/subjects
courses
courses/:id
certificates
certificates/:id
certificates/:id/correction
extensions
extensions/:id
prior-outcomes
prior-outcomes/:id
withdrawals
withdrawals/:id
integrity
integrity/:id
separation-cases
separation-cases/:id
profile-requests
profile-requests/:id
compliance/annual
compliance/subjects
reports
history
```
Departmental dashboard, incoming ordinary applications, review with teaching records/course eligibility/reason, special cases (owner decision, 30 December 2026), decisions, faculty participation, certificates, extensions, compliance and historical reports; personal faculty workspace distinct.

HoD `/hod/`:
```
overview
applications
applications/:id
direct-applications
decisions
quotas
quotas/default
quotas/:id
quotas/:id/edit
quotas/:id/reservations
quotas/:id/history
faculty
faculty/:id
faculty/:id/applications
faculty/:id/compliance
courses
courses/:id
certificates
certificates/:id
certificates/:id/correction
extensions
extensions/:id
prior-outcomes
prior-outcomes/:id
withdrawals
withdrawals/:id
integrity
integrity/:id
separation-cases
separation-cases/:id
compliance/annual
compliance/subjects
profile-requests
profile-requests/:id
reports
history
```
Review, the DRC Head's own applications, departmental default quota, offering limit utilization/revisions/seat ledger, faculty drilldown, course monitoring, single certificate review/correction, extension decisions, prior outcome verification, rare integrity/separation cases, department report and corrections. Existing personal obligations only if retained from eligible role.

Principal `/principal/`:
```
overview
departments
departments/:id
faculty/:id
applications
applications/:id
quotas
quotas/:id
certificates
compliance/annual
compliance/subjects
risks
provisioning
reports
reports/history
audit
```
Real eligible faculty counts, annual/Silver rates, pending applications, expiry, quota utilization, certificate queue, risks; compare department and drill down; no blanket write.

Admin `/admin/`:
```
overview
setup/checklist
staff
staff/new
staff/:id
staff/:id/edit
staff/:id/employment
staff/:id/departments
staff/:id/transfer
staff/:id/appointments
staff/:id/teaching
staff/:id/provisioning
staff/:id/audit
departments
departments/new
departments/:id
departments/:id/edit
academic-years
academic-years/new
academic-years/:id
academic-years/:id/configuration
subjects
subjects/new
subjects/:id
teaching-assignments
teaching-assignments/new
teaching-assignments/:id
appointments
appointments/new
appointments/:id
delegations
delegations/new
imports
imports/new
imports/:id/preview
imports/:id/results
profile-requests
profile-requests/:id
identity-links
identity-links/:id
providers
providers/offerings/:id/history
notifications
operations
operations/jobs
operations/reconciliation
audit
settings
```
Detailed institutional control centre including imports preview/commit/errors, full faculty history, authority changes, data provenance, configuration, operational status. No unrestricted academic decisions.

Future `/app/technical-talks` and `/app/external-events`: reserved future module landing pages only, clearly labeled. No fake workflows; only intentional product placeholders.

## 24. Reporting and audit

DRC/HoD monitor faculty, applications, DRC/HoD decisions, rejection counts, quota, enrollment, exams, certificates, extensions, annual and Silver, expiry and risks. Principal aggregates all authorized departments and drilldowns, AY filters/comparisons and history. Annual denominator eligible established obligations (including retained pre-promotion obligations), not exempt people; subject denominator actual applicable subject obligations. Define metrics visibly; no fabricated statistics. Distinguish historical as-of report (knowledge at selected recorded time) vs latest reconciled historical report (current knowledge of earlier AY). Example June 30 incomplete, Aug exam in buffer, Sep verified → both June report and Sep reassessment reproducible. Preserve snapshots, evidence/policy versions and effective/recorded history. Audit all consequential actions: staff/employment/transfer/appointment/delegation/quota/reservation/release/application/extension/certificate upload/verification/rejection/correction/compliance/import/rebinding. Actor, historical role, department, effective event and actual recorded time, old/new, reason, policy, request ID. Append-only; no secrets. CSV exports authorized, include AY, filters, report timestamp/mode/status definitions, formula-injection safe.

## 25. Transactions, concurrency and independent states

One application can be approved, quota consumed, exam completed, certificate pending, within buffer, annual and Silver incomplete and transferred simultaneously. Never overload one status field. Atomic submit+reservation+task, rejection+release, approval+confirmation, extension+deadline, certificate verification+credit, reversal+reassessment, transfer+task routing, authority revocation+stale prevention, import+official records, separation+closure/release. If downstream work deferred, durable outbox in same transaction and honest pending status. Last seat race only one succeeds via PostgreSQL locks; unique active canonical application and offering; consistent lock order, short transactions, bounded safe retries for deadlock/serialization. Concurrent first-approval certificate/extension/same-stage application: one successful transition, others see current state, no duplicate credits; DRC and HoD application stages distinct. Stale record version → safe conflict and refresh. Double clicks/network retry/response lost after commit/restart/import retry/scheduler rerun idempotent. No external HTTP inside critical lock.

## 26. Notifications and scheduler

In-app notifications for submission, approval/rejection (also to the other reviewer), certificate upload/verify/reject, extension request/decision, upcoming exam/completion/Silver deadlines, expiry, correction, reassignment, configuration issue. No duplicate spam. Native lightweight scheduler with PostgreSQL durable jobs, deadline reconciliation, reminders, expiry, quota, provider refresh, effective appointment and year activation, compliance, notification retries. Server offline over deadline: reconcile elapsed time/startup, pending jobs and authorities; API checks authoritative date/authority regardless of scheduler. Optional actual institutional email if configured; in-app works without, email failure never rolls back academic commit, no fabricated send. Avoid mandatory distributed infrastructure.

## 27. Security and environment

Enforce scoped queries and private downloads, direct-object protection, no client-supplied role escalation, self-approval, stale authority, cross-department access, arbitrary history edits. Strict validation, parameterized SQL, XSS, CSRF, CORS, headers/CSP, login rate limits, request/upload sizes, safe errors, safe external fetch, dependency review. Private evidence storage, validated content not extension alone, malware quarantine, safe preview/download headers. TLS, least privilege, separate migration creds where practical, protected backup and immutable audit. Never weaken TLS; broad hosted credential risk documented. `.gitignore` excludes `.env`, `.env.*` except `.env.example`, evidence, raw imports, backups, tokens, private logs/test artifacts. Config validate startup, missing credentials clearly explained. See bundled environment template. Test-only auth must not be reachable in production.

## 28. Edge-case register (required automated acceptance cases)

For each case implement trigger, expected behavior, enforcement, clear UI feedback, recovery/prevention and test. IDs from prior master:

| ID | Trigger | Required result |
|---|---|---|
| EC-001 | New semester offering ID for certified same course | Exact normalized title blocks repeat |
| EC-002 | Provider slow/unavailable | Timeout/retry, existing data preserved, no complex infrastructure |
| EC-003 | Approved failure/expiry | Consumed seat retained; unsatisfied if no alternative |
| EC-004 | Certificate upload | PDF+official verification link/QR, genuine reviewer checks |
| EC-005 | Mid-year transfer | Origin quota, destination review, origin limited read |
| EC-006 | Null exam | Not announced, deadline unchanged |
| EC-007 | First certificate approval | Completed, no second approval |
| EC-008 | Pending app | Seat held |
| EC-009 | Exam/upload in buffer | Original AY, one clock |
| EC-010 | Lower quota below occupancy | No eviction, block new, reconcile |
| EC-011 | Joined after old year | Hide ineligible year |
| EC-012 | HoD leave | Time-boxed delegate, no own case |
| EC-013 | Temporary no authority | Pending, held seats, Admin warning |
| EC-014 | DRC becomes Acting HoD | Reassign pending, preserve role history |
| EC-015 | Exempt roles | No new mandatory NPTEL duties |
| EC-016 | Last-seat race | Exactly one succeeds |
| EC-017 | Repeated submit | One application/reservation |
| EC-018 | Previous failed attempt | New eligible attempt after verified outcome |
| EC-019 | Simultaneous course import | One offering record, separate valid apps |
| EC-020 | Same cert for two AYs | Block double annual credit |
| EC-021 | One of two 4-week courses | 50%, incomplete |
| EC-022 | 4-week then 12-week | Satisfy 12-week pathway |
| EC-023 | Timely upload reviewed late | Allow verification |
| EC-024 | Provider certificate delay | Timely extension if needed |
| EC-025 | Late extension | Block |
| EC-026 | Concurrent extension decisions | One final decision |
| EC-027 | Wrong AY selected when extending | Bind actual application/obligation |
| EC-028 | AY ends during pending approval | Preserve origin, revalidate eligibility |
| EC-029 | Next AY absent | Alert, block ambiguous new actions |
| EC-030 | Teaching subject changes | Retain prior obligation |
| EC-031 | Repeated teaching | No reset |
| EC-032 | One cert covers multiple subjects | Explicit relevant mappings allowed |
| EC-033 | Annual and Silver eligible | Both credit types |
| EC-034 | Valid cert below 75 | Annual possible, not Silver |
| EC-035 | Valid URL but ineligible course | Import not eligibility |
| EC-036 | Another person's cert | Block and review evidence |
| EC-037 | Score sharing not fulfilled | Record issue, no fake confirmation |
| EC-038 | Provider metadata changes | Version, reassess material changes |
| EC-039 | Transfer pending approval | Destination reviews |
| EC-040 | Separation during course | Chronology-specific closure/quota |
| EC-041 | Rejoin | Same identity, new employment |
| EC-042 | Official email changes | Preserve identity/history |
| EC-043 | Admin+HoD | No academic escalation |
| EC-044 | Stale page | Conflict/refresh |
| EC-045 | Server offline deadline | Reconcile on startup and request |
| EC-046 | Manual certificate reversal | Recalculate, retain quota |
| EC-047 | Wrong uploaded cert | Authorized correction with versions |
| EC-048 | Change approved course URL | Block substitution |
| EC-049 | Historical report after buffer | As-of and latest modes |
| EC-050 | Promote mid-AY | Retain existing, no new exempt-role duties |
| EC-051 | Institutional email absent roster | Deny provisioning |
| EC-052 | Separated session | Revoke/deny |
| EC-053 | Repeated CSV | Idempotent |
| EC-054 | Invalid import rows | Preview, no uncontrolled partial commit |
| EC-055 | Conflicting appointments | Reject |
| EC-056 | Delete referenced department | Archive |
| EC-057 | Delete referenced subject | Retain history |
| EC-058 | Malicious PDF | Reject/quarantine |
| EC-059 | Arbitrary URL | Reject unsafe fetch |
| EC-060 | Notification failure | Preserve decision, retry delivery |
| EC-061 | Transaction fails | Roll back all related writes |
| EC-062 | Change URL record/year ID | Scoped authorization |
| EC-063 | Storage full | Reject incomplete write, alert |
| EC-064 | Machine failure | Tested backup/restore |
| EC-065 | Historical employment correction | Version and reassess |
| EC-066 | Expired delegate | Deny |
| EC-067 | Default quota changes | Established offering limits preserved unless explicit revision |
| EC-068 | Distinct courses same title | Controlled identity ambiguity |
| EC-069 | Unapproved course cert | No ordinary recognition |
| EC-070 | Principal unauthorized approval | Deny |
| EC-071 | Joining near year end | Full target |
| EC-072 | Two 8-week courses | No annual, eligible Silver possible |
| EC-073 | Cert covers five subjects | Five authorized mappings |
| EC-074 | Multi-credit cert invalidated | Recalculate all dependencies |
| EC-075 | Provider delay discovered after expiry | No late extension |
| EC-076 | Pending extension at expiry | No auto extension |
| EC-077 | Promoted before own certificate review | Preserve, non-self reviewer |
| EC-078 | Promoted after missed deadline | Deficiency retained |
| EC-079 | Transfer pending | Destination review |
| EC-080 | Destination rejects | Release origin pool |
| EC-081 | Multiple transfers | No duplicate seats |
| EC-082 | HoD returns to Faculty mid-AY | Full obligation if not already established |
| EC-083 | Reviewer corrects after expiry | Preserve history, no bypass |
| EC-084 | One mapping invalid | Remove only affected credit |
| EC-085 | New subject already relevant certificate | Review existing evidence, no forced repeat |

Additional chronology tests: exam before separation verified after; same-day separation/commencement unknown order; enrolled pre-commencement separation; post-start separation; withdrawal post-start; application rejection post-start; rejoin; retroactive teaching correction; corrected prior failure to valid certificate after newer attempt (integrity review, suspend newer recognition, retain audit and quota until decision); no silent deletion. UI messages should explain repeat, no seats, already verified, unannounced exam, expired/no extension, reassigned department, expired authority and provider unavailable with valid remediation.

## 29. Nonfunctional requirements

Five-user scale: indexed reads generally below one second and ordinary DB mutations around one second where remote latency permits, measure rather than claim. Pagination, no repeated unnecessary calls, progress for external fetch/upload. Maintain strict TS and clear domain boundaries, tests and docs, no giant components/global mutable state. Durable persistence, rollback, retry, startup reconciliation and backup. Future modules reuse identity/authority/AY/evidence/notification/audit/reporting, not speculative distributed scale. Maintained Chrome/Edge/Firefox and common mobile browsers; native Linux setup. Accessibility WCAG 2.2 AA target and responsive validation as above.

## 30. Tests and acceptance

Feature complete only UI+API+authorization+DB+audit+errors+relevant edge tests work. Unit: normalization, duration/progress, threshold, date/calendar, AY/eligibility/joining, deadline/buffer, roles, transitions, quota, URL, metadata, transfer. Boundaries: 74.99/75%, 4/8/12 weeks, June30/July1, exact cutoff, leap year, null exam, zero capacity. Real isolated PostgreSQL integration: FK/unique/active canonical, no duplicate annual credit, rollback, reservations/reduction/last-seat race, concurrent certificate and extension, transfer, roles/delegations, separation, history/import. API: unauthenticated/wrong roster/role/dept/self/stale/duplicate/invalid transition/fields/upload/expiry/provider. Frontend: route, loading/empty/error, forms, year selector/sidebar, role navigation, applications/quotas/compliance/certificates/extensions/history. No test-only login bypass in operational build.

Playwright E2E required scenarios:
1. Admin authenticates, creates department/year/staff/teaching/roles, checks obligations.
2. Faculty imports course, drafts/submits, seat held, one approval by the DRC Head or HoD confirms seat, the other reviewer is informed.
3. DRC or HoD rejects, seat released and history retained.
4. DRC own app routes directly HoD, no self-review.
5. Approved participation, isolated genuine test evidence, single DRC/HoD verification, annual/Silver recalculation.
6. Two distinct four-week certificates, 50 then 100%.
7. Historical AY buffer upload and original-year credit, no double annual credit.
8. Timely extension decision/history and late block.
9. Transfer pending, destination review, origin quota release/consumption.
10. DRC becomes Acting HoD after review, can finalize same case, role history/no self.
11. Verified certificate manually rejected, all affected compliance recalculated, quota retained.
12. Principal report drilldown, unauthorized mutation denied.
13. Minimal isolated import validate/preview/commit/re-import no duplicates.
14. AY rollover preserves old records and authorized outstanding actions, new obligation independent.

Capture representative screenshots 1440, 1024, 768, 390; inspect header/sidebar/year/nav/tables/forms/reviews/dashboard/empty/dialogs/mobile. Run axe plus keyboard/dialog/drawer focus, announcements, contrast, reduced motion, zoom. Live integration checks real PostgreSQL, Google OIDC, supported course retrieval and official cert link where credentials/permissions available. Mock tests prove internal logic only, not real provider availability or live account sign-in. Actual results in TEST_RESULTS, never fabricate.

## 31. Dependency-aware implementation roadmap

0. Inspect repo/environment, Git, persist master/AGENTS/task registry/traceability/checkpoint. If existing, preserve correct work and reconcile, never regenerate blindly.
1. Native Node/npm workspaces, strict TS, Fastify/React, contracts/env/logging/health/lint/test, frontend talks to actual backend.
2. Secure real DB read-only inspection, migration plan and safe apply, transactions/repos, isolated test database, verify persistence.
3. Institutional core staff/dept/employment/AY/subjects/teaching/roles/delegations/onboarding.
4. Google OIDC, session, identity link, scope guards, bootstrap and real login where permitted.
5. Complete Admin pages/imports/corrections, institutional setup through UI.
6. Shared shell/tokens/sidebar/year/nav/tables/forms/feedback/responsive.
7. Provider adapter/title normalization/offering/default quotas/atomic reservation/reconciliation, live fetch and concurrency test.
8. Draft/submit/review/final/direct/rejection/withdrawal/transfer/timeline end-to-end.
9. Participation/enrollment/exam/deadline/extension/countdown/expiry.
10. Private PDFs/verification links/checklist/first approval/reject/correction/history.
11. Annual+Silver engines, mappings, dual credit, recalculation/boundaries.
12. DRC/HoD/Principal workspaces, real reports/audit/export/history.
13. Scheduler/outbox/notifications/backup/restore/startup recovery/provider failure/admin operations.
14. Security authorization/file/SSRF/session/concurrency/deadline/transfer/role/separation tests.
15. Every route, no dead navigation, visual and responsive/accessibility verification, remove fake functionality.
16. Clean native install/build/typecheck/lint/unit/integration/E2E/dependency review/migration verification/docs/release decision/checkpoint.
Complete vertical slices and continue until all applicable requirements implemented and verified or explicit external blocker documented.

## 32. Native execution, backups, deliverables

Provide actual npm scripts: `npm ci`, `npm run db:check`, `db:status`, `db:migrate`, `bootstrap:admin`, `dev`, `build`, `npm start`, `verify`, `test`, `test:integration`, `test:e2e`, `resume:status`. Native Node backend and Vite development; production-style compiled React served by backend where appropriate, localhost default, authorized LAN only, HTTPS guidance. Persistent private evidence location; backup DB/schema/migration metadata/files and non-secret configuration with manifest and consistency plan using supported PostgreSQL/provider tools; verify backup and isolated restore with smoke/reconciliation, never overwrite operational database to test. Document install, startup, restart, OAuth, onboarding, CSV/XLSX templates, roles, years, troubleshooting, migration and recovery.

Deliver complete React/Fastify/TS source, packages/lockfile, migrations/constraints/indexes, transaction services, actual integration, evidence, jobs, reports/Admin, all required docs and checkpoints, tests and actual results/screenshots. No unimplemented required TODOs/dead links/placeholder functions. Future module landings only. Document deviations and exact blockers. Task state and next action durable. Review source and tests before declaring done.

## 33. Genuine unresolved or external dependencies

Obtain current rotated database URL privately, real Google OAuth config, authorized initial Admin, real roster/departments/teaching/roles, actual quotas and buffer settings, approved machine/network and real account-holder UAT. Do not invent. Narrow policy exceptions: emerging-technology exception authority beyond ordinary departmental review; final authority for promoted applicant if no independent authorized delegate; previously unsubmitted late evidence recognition; formal attestation beyond authoritative Admin teaching import; pre-employment or ambiguous historical certificates. Implement ordinary workflows, safe restricted state for unresolved exceptions, no invented authority. Provider may not expose all fields, enrollment/attendance/scores/score-sharing or automatic authenticity; use real evidence/manual reviewer checks. Do not reopen established approval questions. Never pretend absent external input succeeded.

## 34. Release gates and final audits

Record pass/fail/blocked evidence for each: native no Docker; no Python; real DB persistence; non-destructive migrations; onboarding; accurate live OIDC status; scope authorization; real course import; repeat; quota race; ordinary approval; DRC direct; certificate upload/review; single certificate approval; manual correction history; strict duration; two 4-week; multiple Silver mappings; dual credit; year context; one clock; no late extension; transfer; role change; separation; historical reporting; imports; profile corrections; complete UI routes; responsive; accessibility; backup/restore; scheduler recovery; persistent AI resume; all limitations documented. GO / CONDITIONAL GO / NO-GO based on actual evidence; real institutional sign-in, account-holder UAT and safeguards distinguish implementation from operational release readiness.

Two audits: (1) functional traceability of every role, application/certificate/transfer/quota/eligibility/deadline/year/Silver/import/report/UI feature and native persistence/resume; (2) engineering integrity: no fake auth/data/results, secret commits, destructive live reset, unsupported approval, unverified evidence, duplicate credits or race, stale roles, cross-dept leakage, lost history, unsafe URL/file access, late bypass, inaccessible controls, dead routes, incomplete tasks marked verified. Document actual evidence, not unsupported claims. Build complete AKUS; simple user workflows, rigorous backend, minimal infrastructure, permanent identities, effective authority, accurate academic years, authentic evidence and durable continuity.

# END OF AKUS MASTER PROJECT IMPLEMENTATION PROMPT

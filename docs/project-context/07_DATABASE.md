# PostgreSQL data dictionary

Physical schema from schema-only rendering of the retained December installation AKUS backup. Its manifest contains the first 28 migration checksums and each matched the current file. Migration 029 entries were added from its source at deployment. This reads archive definitions only. No live rows or evidence were used. Counts include the runner-created ledger. Compare these names with the conceptual entities in [DATABASE_DESIGN](../DATABASE_DESIGN.md).

## Ownership and invariants

Staff UUID → employment periods → dated departmental assignments and appointments. Login binding is separate from the staff key. Teaching assignments establish subject obligations. Canonical titles group provider offerings; reservations reference a department’s exact offering. Applications carry originating and responsible departments. Participation, certificates, extensions, mappings and credits retain their own lifecycles. PostgreSQL supplies the institutional calendar and enforces transitions inside the transaction. btree_gist supports exclusions on overlapping date ranges. Audit, snapshot and notification relations preserve history and delivery state.

## Migration ledger

Apply forward SQL with scripts/database.ts. It locks and checks the recorded ordered prefix before writing DDL and ledger rows. For a conflict inspect the ledger before attempting another change. PK and UNIQUE backing indexes appear under their constraints below.

| Migration | Defines or revises (examples) | SHA-256 |
|---|---|---|
| [001_institution.sql](../../database/migrations/001_institution.sql) | nonempty, role_code, today, departments, staff_members, employment_periods, department_assignments | 839fc4c1af506bbd8e0074373ff36f10c0406565490c7ab7c3a53e629404b080 |
| [002_academic.sql](../../database/migrations/002_academic.sql) | canonical_courses, course_offerings, course_metadata_versions, department_quota_policies, department_offering_quotas, nptel_applications, quota_reservations | 68b4fa765fbf254ddaf9cb10efd78da7bab392fc35eea0ea945df46cc1a99b01 |
| [003_workflows.sql](../../database/migrations/003_workflows.sql) | reconcile_obligations, reviewer, fail, record_event, submit_application, decide_application | a137991833cbdb1bb483def46d65e6efb74eb8ad9d2502e181327acf1875f37c |
| [004_evidence_decisions.sql](../../database/migrations/004_evidence_decisions.sql) | request_extension, decide_extension, decide_certificate | 453df74170b25ab0bdcb53da24bce8ed0f242b94f1f8606e19afbc3af33f3f1b |
| [005_administration.sql](../../database/migrations/005_administration.sql) | work_items, report_snapshots, faculty_profile_details, profile_change_requests, import_batches, import_rows, departmental_metrics | f73a8440f1ae9029b4b3394dee99406139cc2ff86bc351e0cf619b8b44aabe45 |
| [006_employment_outcomes.sql](../../database/migrations/006_employment_outcomes.sql) | separation_cases, separation_snapshots, prior_course_outcome_reviews, integrity_reviews, check_repeat_history, enforce_historical_repeat, withdraw_application | 78d57a7fc7e563a67ea066f3296af862ec35cfa6bc8250a2727f95bb13673c8f |
| [007_authority.sql](../../database/migrations/007_authority.sql) | change_appointment, make_delegation | aa29c630b9edc7c1dc0185b0664e23d6ed47ce4e2b784f4da8d2e3c04d5ef518 |
| [008_history.sql](../../database/migrations/008_history.sql) | transfer_snapshots, immutable_transfer, capture_transfer, preserve_origin, guard_unresolved_attempt, prevent_unresolved_repeat, certificate_subject_mappings | bab5999c5aa81bd7599ff38d994bc1748d6cddbd28b2f16d6cde4182dce1cb68 |
| [009_retrospective_verification.sql](../../database/migrations/009_retrospective_verification.sql) | decide_certificate | f8138ab096a007add36431c4118e263f022771c342755d2960047f5bb7c9ca4b |
| [010_review_access.sql](../../database/migrations/010_review_access.sql) | review_permissions, case_access, integrity_reviews, suspend_repeat_recognition, resolve_integrity | fca38fda0ffbe5c4fcad71e58ca1043640a065412737b053a3ccbe50d9f0e280 |
| [011_reporting.sql](../../database/migrations/011_reporting.sql) | reporting_staff_years, departmental_metrics, capture_report_changes, report_capture_queue, enqueue_report_capture, flush_report_capture, queue_report | 7c9482c6fee4305c09c2e3cea797dd3ada061a09aad73bda9f73b9cc769fdfe3 |
| [012_participation_documents.sql](../../database/migrations/012_participation_documents.sql) | participation_evidence, immutable_participation_document, record_participation_document, decide_application | d735949aed1b98850648fd627aa9078d048f7bf542cbbdd50f4ec0ea5333a287 |
| [013_withdrawal_chronology.sql](../../database/migrations/013_withdrawal_chronology.sql) | withdrawal_reviews, request_withdrawal, resolve_withdrawal | d9b52ff56bde5fb91b08957ec0249af59df3f349d1042488f3b2dbf117c353d5 |
| [014_request_replay.sql](../../database/migrations/014_request_replay.sql) | idempotency_records | 4136c08787fb71ab08e0bf9c7d634eb92b9df82119f73afd6fb3710d4e6bd1a1 |
| [015_teaching_corrections.sql](../../database/migrations/015_teaching_corrections.sql) | teaching_assignments, subject_obligations, qualifying_teaching, subject_progress, revise_teaching, reconcile_obligations | ab818276028b209db8f8ad9b6c41b047117a5c3e5c72c6b121c8b9b6dfc4431c |
| [016_review_routing.sql](../../database/migrations/016_review_routing.sql) | validate_review_transition, validate_final_review, notify_reviewers, queue_academic_notification, notify_new_task, notify_certificate_upload, notify_extension_request | a68e7126850a9bab44b8528455887d3834eada23c05a5315e501e43f1b984f04 |
| [017_scheduled_reconciliation.sql](../../database/migrations/017_scheduled_reconciliation.sql) | academic_years, reconcile_calendar, authorize_year_activation, run_reconciliation | c92d63857fbc8476a9868e0b7d16f04a38a980367f92d284dcbf93ea38825b21 |
| [018_certificate_correction_files.sql](../../database/migrations/018_certificate_correction_files.sql) | certificate_correction_files, immutable_correction_files, timely_certificate_files, validate_certificate_file_change, require_timely_correction | 20b0fb4365dc03ac4ed889a33a484bb2d424a59bf4da7c2c2000086fc72484b0 |
| [019_historical_certificate_upload.sql](../../database/migrations/019_historical_certificate_upload.sql) | historical_submission_allowed | f54647a6578f702b07d74868c2e5537cc7fea7e41a515a7bc20d6bb99a13dc52 |
| [020_compliance_drilldowns.sql](../../database/migrations/020_compliance_drilldowns.sql) | reporting_annual_obligations, reporting_subject_obligations | 167250590acc4c1c9021888a007e61407d1adfefa3fb86fa680345ff47df4101 |
| [021_official_profile_corrections.sql](../../database/migrations/021_official_profile_corrections.sql) | profile_change_requests, decide_profile_change | 72bb5acd0887ea689457885250fe4240992dac529e88374388428006c24cba89 |
| [022_assignment_correction_requests.sql](../../database/migrations/022_assignment_correction_requests.sql) | profile_change_requests, profile_correction_events, decide_profile_change | 918d6a762091db2f48c92e4e16f1b2aea8a5fb624c304c7fe54c58f0b4d37eb1 |
| [023_course_identity.sql](../../database/migrations/023_course_identity.sql) | canonical_courses, nptel_applications, correct_course_identity | e7af0f348394cc3e05698eb93305c32870fb0c972b039bb58f6bceacfed5ed60 |
| [024_employment_corrections.sql](../../database/migrations/024_employment_corrections.sql) | employment_periods, version_employment_period, version_employment, annual_obligations, eligible_annual_dates, reconcile_obligations, employment_eligible_certificates | 733592218c1fbc71b6457dbf1a832947ceaf5080f6e8430b5e5bfeaf693f0559 |
| [025_notification_delivery.sql](../../database/migrations/025_notification_delivery.sql) | notifications, notification_deliveries, recipient_notifications, deliver_notification, deliver_new_notification, deliver_to_inbox, run_reconciliation | 3062ed75b64140ae33a9a928d6d3eb4ff87dfedc8d8d5c5d6635cb49f9581615 |
| [026_pending_review_notices.sql](../../database/migrations/026_pending_review_notices.sql) | reconcile_review_notices, run_reconciliation | 30fef434b6f0727c3e03e1e6f11493f67e8daa716f8b89a906906869bb987c99 |
| [027_import_previews.sql](../../database/migrations/027_import_previews.sql) | import_batches, import_rows, import_status_history, record_import_status, import_status | 04c8f5350658486ad6d587ccf260122b7f006bd65f3f2ff941044d06e316fea1 |
| [028_institutional_notices.sql](../../database/migrations/028_institutional_notices.sql) | notify_profile_reviewer, on_profile_review, route_profile_notice, on_transfer_snapshot, notify_application_transfer, reconcile_due_work, run_reconciliation | a6418fda9c8be5b84a8401da7f4a6cabeeebe75eecd0aafd9a47b2680cc3ecfa |
| [029_certificate_replacement.sql](../../database/migrations/029_certificate_replacement.sql) | certificate_review_files, validate_certificate_file_change, replace_certificate | 8075e7e200d7ce7d1c567b5e68a226b10e6e5aba249c0a27d9c652210a8e5068 |
| [030_complete_workflows.sql](../../database/migrations/030_complete_workflows.sql) | course_title, spoken_date, due_phrase, keep_declared_enrollment, prevent_duplicate_teaching, reassess_obligations, retain_faculty_role, drc_unavailable, route_unreviewable_applications, waiting_reviews, notify_course_history, office_name, notify_authority_change, apply_import_row, apply_import_rows, discard_expired_records; idempotency_records.created_at; redefined review, reminder and reconciliation functions | cf2e5f98466c1ece0a7a605f86bfd2a381ee09e82d1b8f5b15d5ed23f2da4fbe |
| [031_one_acceptance.sql](../../database/migrations/031_one_acceptance.sql) | leads_drc, route_unreviewable_applications, submit_application, decide_application, resolve_withdrawal, resolve_integrity, suspend_repeat_recognition, decide_profile_change, keep_declared_enrollment, waiting_reviews, notify_profile_reviewer, last_decision, inform_other_reviewer; drops drc_unavailable | ae26084969d5a3ec5b9413528b72afa443d93fc6d6fd18cf8f703607cc5fa06d |

## Tables, column types, constraints and access paths

52 tables. UUID primary keys, foreign keys, checks, uniqueness and defaults below are database declarations. PostgreSQL date columns cross the API as calendar strings. nonempty constrains text; role_code enumerates FACULTY, DRC_HEAD, HOD, PRINCIPAL and ADMIN. A nullable end commonly represents an open period, with the exclusive upper date for authority.

### academic_years

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
start_date date NOT NULL,
end_date date GENERATED ALWAYS AS (((start_date + '1 year -1 days'::interval))::date) STORED,
buffer_months integer NOT NULL,
status text DEFAULT 'PLANNED'::text NOT NULL,
version integer DEFAULT 1 NOT NULL,
activation_authorized_at timestamp with time zone,
CONSTRAINT academic_years_buffer_months_check CHECK ((buffer_months >= 0)),
CONSTRAINT academic_years_start_date_check CHECK (((EXTRACT(month FROM start_date) = (7)::numeric) AND (EXTRACT(day FROM start_date) = (1)::numeric))),
CONSTRAINT academic_years_status_check CHECK ((status = ANY (ARRAY['PLANNED'::text, 'ACTIVE'::text, 'ENDED'::text, 'ARCHIVED'::text])))
~~~

- `academic_years_pkey PRIMARY KEY (id)`
- `academic_years_start_date_key UNIQUE (start_date)`
- `CREATE UNIQUE INDEX one_active_year ON akus.academic_years USING btree (status) WHERE (status = 'ACTIVE'::text);`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.academic_years FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`

### annual_compliance_credits

~~~sql
certificate_id uuid NOT NULL,
obligation_id uuid NOT NULL,
canonical_id uuid NOT NULL,
weeks integer NOT NULL,
active boolean DEFAULT true NOT NULL,
CONSTRAINT annual_compliance_credits_weeks_check CHECK ((weeks > 0))
~~~

- `annual_compliance_credits_pkey PRIMARY KEY (certificate_id)`
- `annual_compliance_credits_canonical_id_fkey FOREIGN KEY (canonical_id) REFERENCES akus.canonical_courses(id)`
- `annual_compliance_credits_certificate_id_fkey FOREIGN KEY (certificate_id) REFERENCES akus.certificate_submissions(id)`
- `annual_compliance_credits_obligation_id_fkey FOREIGN KEY (obligation_id) REFERENCES akus.annual_obligations(id)`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.annual_compliance_credits FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`

### annual_obligations

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
staff_id uuid NOT NULL,
academic_year_id uuid NOT NULL,
eligibility_date date NOT NULL,
established_at timestamp with time zone DEFAULT now() NOT NULL,
applicable boolean DEFAULT true NOT NULL
~~~

- `annual_obligations_pkey PRIMARY KEY (id)`
- `annual_obligations_staff_id_academic_year_id_key UNIQUE (staff_id, academic_year_id)`
- `annual_obligations_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES akus.academic_years(id)`
- `annual_obligations_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES akus.staff_members(id)`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.annual_obligations FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`

### application_review_tasks

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
application_id uuid NOT NULL,
required_role akus.role_code NOT NULL,
department_id uuid NOT NULL,
opened_at timestamp with time zone DEFAULT now() NOT NULL,
closed_at timestamp with time zone
~~~

- `application_review_tasks_pkey PRIMARY KEY (id)`
- `application_review_tasks_application_id_fkey FOREIGN KEY (application_id) REFERENCES akus.nptel_applications(id)`
- `application_review_tasks_department_id_fkey FOREIGN KEY (department_id) REFERENCES akus.departments(id)`
- `CREATE UNIQUE INDEX one_open_task ON akus.application_review_tasks USING btree (application_id) WHERE (closed_at IS NULL);`
- `CREATE TRIGGER notify_new_task AFTER INSERT OR UPDATE OF department_id ON akus.application_review_tasks FOR EACH ROW EXECUTE FUNCTION akus.queue_academic_notification();`

### audit_events

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
actor_id uuid,
actor_role akus.role_code,
appointment_id uuid,
department_id uuid,
resource akus.nonempty NOT NULL,
resource_id uuid NOT NULL,
event akus.nonempty NOT NULL,
previous_state jsonb,
new_state jsonb,
reason akus.nonempty NOT NULL,
request_id akus.nonempty NOT NULL,
effective_date date,
recorded_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
policy_version text DEFAULT '2026-12-03'::text NOT NULL
~~~

- `audit_events_pkey PRIMARY KEY (id)`
- `audit_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES akus.staff_members(id)`
- `audit_events_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES akus.role_appointments(id)`
- `audit_events_department_id_fkey FOREIGN KEY (department_id) REFERENCES akus.departments(id)`
- `CREATE INDEX audit_resource_history ON akus.audit_events USING btree (resource, resource_id, recorded_at);`
- `CREATE TRIGGER protect_audit BEFORE DELETE OR UPDATE OR TRUNCATE ON akus.audit_events FOR EACH STATEMENT EXECUTE FUNCTION akus.reject_history_edit();`

### authentication_events

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
staff_id uuid,
event akus.nonempty NOT NULL,
request_id text NOT NULL,
recorded_at timestamp with time zone DEFAULT now() NOT NULL
~~~

- `authentication_events_pkey PRIMARY KEY (id)`
- `authentication_events_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES akus.staff_members(id)`

### authority_delegations

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
appointment_id uuid NOT NULL,
staff_id uuid NOT NULL,
start_date date NOT NULL,
end_date date NOT NULL,
actions text[] NOT NULL,
reason akus.nonempty NOT NULL,
revoked_at timestamp with time zone,
CONSTRAINT authority_delegations_actions_check CHECK ((cardinality(actions) > 0)),
CONSTRAINT authority_delegations_check CHECK ((end_date > start_date))
~~~

- `authority_delegations_pkey PRIMARY KEY (id)`
- `authority_delegations_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES akus.role_appointments(id)`
- `authority_delegations_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES akus.staff_members(id)`

### canonical_courses

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
normalized_title akus.nonempty NOT NULL,
title akus.nonempty NOT NULL,
identity_reference text DEFAULT ''::text NOT NULL
~~~

- `canonical_courses_normalized_title_identity_reference_key UNIQUE (normalized_title, identity_reference)`
- `canonical_courses_pkey PRIMARY KEY (id)`

### canonical_subjects

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
code akus.nonempty NOT NULL,
name akus.nonempty NOT NULL,
archived boolean DEFAULT false NOT NULL,
version integer DEFAULT 1 NOT NULL
~~~

- `canonical_subjects_code_key UNIQUE (code)`
- `canonical_subjects_pkey PRIMARY KEY (id)`

### certificate_correction_files

~~~sql
certificate_id uuid NOT NULL,
file_id uuid NOT NULL,
received_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
actor_id uuid NOT NULL,
reason akus.nonempty NOT NULL
~~~

- `certificate_correction_files_file_id_key UNIQUE (file_id)`
- `certificate_correction_files_pkey PRIMARY KEY (certificate_id, file_id)`
- `certificate_correction_files_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES akus.staff_members(id)`
- `certificate_correction_files_certificate_id_fkey FOREIGN KEY (certificate_id) REFERENCES akus.certificate_submissions(id)`
- `certificate_correction_files_file_id_fkey FOREIGN KEY (file_id) REFERENCES akus.evidence_files(id)`
- `CREATE TRIGGER immutable_correction_files BEFORE DELETE OR UPDATE OR TRUNCATE ON akus.certificate_correction_files FOR EACH STATEMENT EXECUTE FUNCTION akus.reject_history_edit();`

### certificate_subject_mappings

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
certificate_id uuid NOT NULL,
obligation_id uuid NOT NULL,
reason akus.nonempty NOT NULL,
reviewed_by uuid NOT NULL,
active boolean DEFAULT true NOT NULL,
version integer DEFAULT 1 NOT NULL
~~~

- `certificate_subject_mappings_certificate_id_obligation_id_key UNIQUE (certificate_id, obligation_id)`
- `certificate_subject_mappings_pkey PRIMARY KEY (id)`
- `certificate_subject_mappings_certificate_id_fkey FOREIGN KEY (certificate_id) REFERENCES akus.certificate_submissions(id)`
- `certificate_subject_mappings_obligation_id_fkey FOREIGN KEY (obligation_id) REFERENCES akus.subject_obligations(id)`
- `certificate_subject_mappings_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES akus.staff_members(id)`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.certificate_subject_mappings FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`

### certificate_submissions

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
application_id uuid NOT NULL,
status text DEFAULT 'PENDING_VERIFICATION'::text NOT NULL,
version integer DEFAULT 1 NOT NULL,
evidence_version integer DEFAULT 1 NOT NULL,
submitted_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
CONSTRAINT certificate_submissions_status_check CHECK ((status = ANY (ARRAY['PENDING_VERIFICATION'::text, 'VERIFIED'::text, 'REJECTED'::text, 'VERIFICATION_REVERSED'::text])))
~~~

- `certificate_submissions_application_id_key UNIQUE (application_id)`
- `certificate_submissions_pkey PRIMARY KEY (id)`
- `certificate_submissions_application_id_fkey FOREIGN KEY (application_id) REFERENCES akus.nptel_applications(id)`
- `CREATE TRIGGER notify_certificate_upload AFTER INSERT ON akus.certificate_submissions FOR EACH ROW EXECUTE FUNCTION akus.queue_academic_notification();`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.certificate_submissions FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`

### certificate_versions

~~~sql
certificate_id uuid NOT NULL,
version integer NOT NULL,
file_id uuid NOT NULL,
verification_url akus.nonempty NOT NULL,
holder akus.nonempty NOT NULL,
title akus.nonempty NOT NULL,
score numeric(5,2) NOT NULL,
classification akus.nonempty NOT NULL,
actual_exam date NOT NULL,
issued_on date NOT NULL,
reason akus.nonempty NOT NULL,
recorded_by uuid NOT NULL,
recorded_at timestamp with time zone DEFAULT now() NOT NULL,
CONSTRAINT certificate_versions_check CHECK ((issued_on >= actual_exam)),
CONSTRAINT certificate_versions_score_check CHECK (((score >= (0)::numeric) AND (score <= (100)::numeric)))
~~~

- `certificate_versions_pkey PRIMARY KEY (certificate_id, version)`
- `certificate_versions_certificate_id_fkey FOREIGN KEY (certificate_id) REFERENCES akus.certificate_submissions(id)`
- `certificate_versions_file_id_fkey FOREIGN KEY (file_id) REFERENCES akus.evidence_files(id)`
- `certificate_versions_recorded_by_fkey FOREIGN KEY (recorded_by) REFERENCES akus.staff_members(id)`
- `CREATE TRIGGER immutable_evidence_versions BEFORE DELETE OR UPDATE OR TRUNCATE ON akus.certificate_versions FOR EACH STATEMENT EXECUTE FUNCTION akus.reject_history_edit();`
- `CREATE TRIGGER require_timely_correction BEFORE INSERT ON akus.certificate_versions FOR EACH ROW EXECUTE FUNCTION akus.validate_certificate_file_change();`

### completion_deadlines

~~~sql
application_id uuid NOT NULL,
original_date date NOT NULL,
effective_date date NOT NULL,
version integer DEFAULT 1 NOT NULL
~~~

- `completion_deadlines_pkey PRIMARY KEY (application_id)`
- `completion_deadlines_application_id_fkey FOREIGN KEY (application_id) REFERENCES akus.nptel_applications(id)`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.completion_deadlines FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`

### course_metadata_versions

~~~sql
offering_id uuid NOT NULL,
version integer NOT NULL,
source akus.nonempty NOT NULL,
payload jsonb NOT NULL,
retrieved_at timestamp with time zone DEFAULT now() NOT NULL
~~~

- `course_metadata_versions_pkey PRIMARY KEY (offering_id, version)`
- `course_metadata_versions_offering_id_fkey FOREIGN KEY (offering_id) REFERENCES akus.course_offerings(id)`
- `CREATE TRIGGER immutable_metadata BEFORE DELETE OR UPDATE OR TRUNCATE ON akus.course_metadata_versions FOR EACH STATEMENT EXECUTE FUNCTION akus.reject_history_edit();`

### course_offerings

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
canonical_id uuid NOT NULL,
provider akus.nonempty NOT NULL,
external_id akus.nonempty NOT NULL,
url akus.nonempty NOT NULL,
weeks integer,
start_date date,
end_date date,
scheduled_exam date,
eligible boolean DEFAULT false NOT NULL,
metadata_version integer DEFAULT 1 NOT NULL,
CONSTRAINT course_offerings_weeks_check CHECK ((weeks > 0))
~~~

- `course_offerings_id_canonical_id_key UNIQUE (id, canonical_id)`
- `course_offerings_pkey PRIMARY KEY (id)`
- `course_offerings_provider_external_id_key UNIQUE (provider, external_id)`
- `course_offerings_canonical_id_fkey FOREIGN KEY (canonical_id) REFERENCES akus.canonical_courses(id)`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.course_offerings FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`

### course_participations

~~~sql
application_id uuid NOT NULL,
enrolled_on date,
enrollment_verified boolean DEFAULT false NOT NULL,
exam_registered boolean DEFAULT false NOT NULL,
actual_exam date,
score_sharing text DEFAULT 'UNKNOWN'::text NOT NULL,
outcome text DEFAULT 'UNKNOWN'::text NOT NULL,
version integer DEFAULT 1 NOT NULL
~~~

- `course_participations_pkey PRIMARY KEY (application_id)`
- `course_participations_application_id_fkey FOREIGN KEY (application_id) REFERENCES akus.nptel_applications(id)`

### department_assignments

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
staff_id uuid NOT NULL,
employment_id uuid NOT NULL,
department_id uuid NOT NULL,
start_date date NOT NULL,
end_date date,
source akus.nonempty NOT NULL,
CONSTRAINT department_assignments_check CHECK ((end_date >= start_date))
~~~

- `department_assignments_pkey PRIMARY KEY (id)`
- `department_assignments_staff_id_daterange_excl EXCLUDE USING gist (staff_id WITH =, daterange(start_date, end_date, '[)'::text) WITH &&)`
- `department_assignments_department_id_fkey FOREIGN KEY (department_id) REFERENCES akus.departments(id)`
- `department_assignments_employment_id_staff_id_fkey FOREIGN KEY (employment_id, staff_id) REFERENCES akus.employment_periods(id, staff_id)`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.department_assignments FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`

### department_offering_quotas

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
department_id uuid NOT NULL,
offering_id uuid NOT NULL,
origin_year_id uuid NOT NULL,
policy_id uuid NOT NULL,
seat_limit integer NOT NULL,
version integer DEFAULT 1 NOT NULL,
CONSTRAINT department_offering_quotas_seat_limit_check CHECK ((seat_limit >= 0))
~~~

- `department_offering_quotas_department_id_offering_id_key UNIQUE (department_id, offering_id)`
- `department_offering_quotas_pkey PRIMARY KEY (id)`
- `department_offering_quotas_department_id_fkey FOREIGN KEY (department_id) REFERENCES akus.departments(id)`
- `department_offering_quotas_offering_id_fkey FOREIGN KEY (offering_id) REFERENCES akus.course_offerings(id)`
- `department_offering_quotas_origin_year_id_fkey FOREIGN KEY (origin_year_id) REFERENCES akus.academic_years(id)`
- `department_offering_quotas_policy_id_fkey FOREIGN KEY (policy_id) REFERENCES akus.department_quota_policies(id)`

### department_quota_policies

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
department_id uuid NOT NULL,
academic_year_id uuid NOT NULL,
seat_limit integer NOT NULL,
version integer DEFAULT 1 NOT NULL,
CONSTRAINT department_quota_policies_seat_limit_check CHECK ((seat_limit >= 0))
~~~

- `department_quota_policies_department_id_academic_year_id_key UNIQUE (department_id, academic_year_id)`
- `department_quota_policies_pkey PRIMARY KEY (id)`
- `department_quota_policies_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES akus.academic_years(id)`
- `department_quota_policies_department_id_fkey FOREIGN KEY (department_id) REFERENCES akus.departments(id)`

### departments

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
code akus.nonempty NOT NULL,
name akus.nonempty NOT NULL,
archived boolean DEFAULT false NOT NULL,
version integer DEFAULT 1 NOT NULL
~~~

- `departments_code_key UNIQUE (code)`
- `departments_pkey PRIMARY KEY (id)`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.departments FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`

### employment_periods

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
staff_id uuid NOT NULL,
joining_date date NOT NULL,
separation_date date,
source akus.nonempty NOT NULL,
version integer DEFAULT 1 NOT NULL,
CONSTRAINT employment_periods_check CHECK ((separation_date >= joining_date))
~~~

- `employment_periods_id_staff_id_key UNIQUE (id, staff_id)`
- `employment_periods_pkey PRIMARY KEY (id)`
- `employment_periods_staff_id_daterange_excl EXCLUDE USING gist (staff_id WITH =, daterange(joining_date, separation_date, '[)'::text) WITH &&)`
- `employment_periods_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES akus.staff_members(id)`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.employment_periods FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`
- `CREATE TRIGGER version_employment BEFORE UPDATE ON akus.employment_periods FOR EACH ROW EXECUTE FUNCTION akus.version_employment_period();`

### evidence_files

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
staff_id uuid NOT NULL,
storage_key uuid NOT NULL,
original_name akus.nonempty NOT NULL,
size bigint NOT NULL,
sha256 text NOT NULL,
scan_status text NOT NULL,
uploaded_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
CONSTRAINT evidence_files_scan_status_check CHECK ((scan_status = ANY (ARRAY['CLEAN'::text, 'QUARANTINED'::text]))),
CONSTRAINT evidence_files_sha256_check CHECK ((sha256 ~ '^[0-9a-f]{64}$'::text)),
CONSTRAINT evidence_files_size_check CHECK ((size > 0))
~~~

- `evidence_files_pkey PRIMARY KEY (id)`
- `evidence_files_storage_key_key UNIQUE (storage_key)`
- `evidence_files_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES akus.staff_members(id)`

### extension_requests

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
application_id uuid NOT NULL,
previous_date date NOT NULL,
requested_date date NOT NULL,
reason akus.nonempty NOT NULL,
requested_at timestamp with time zone DEFAULT now() NOT NULL,
status text DEFAULT 'PENDING'::text NOT NULL,
version integer DEFAULT 1 NOT NULL,
CONSTRAINT extension_requests_check CHECK ((requested_date > previous_date)),
CONSTRAINT extension_requests_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text, 'EXPIRED_UNDECIDED'::text])))
~~~

- `extension_requests_pkey PRIMARY KEY (id)`
- `extension_requests_application_id_fkey FOREIGN KEY (application_id) REFERENCES akus.completion_deadlines(application_id)`
- `CREATE UNIQUE INDEX one_pending_extension ON akus.extension_requests USING btree (application_id) WHERE (status = 'PENDING'::text);`
- `CREATE TRIGGER notify_extension_request AFTER INSERT ON akus.extension_requests FOR EACH ROW EXECUTE FUNCTION akus.queue_academic_notification();`

### external_identities

~~~sql
staff_id uuid NOT NULL,
issuer text NOT NULL,
subject text NOT NULL,
bound_email akus.nonempty NOT NULL,
bound_at timestamp with time zone DEFAULT now() NOT NULL
~~~

- `external_identities_issuer_subject_key UNIQUE (issuer, subject)`
- `external_identities_pkey PRIMARY KEY (staff_id)`
- `external_identities_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES akus.staff_members(id)`

### faculty_profile_details

~~~sql
staff_id uuid NOT NULL,
interests text DEFAULT ''::text NOT NULL,
skills text DEFAULT ''::text NOT NULL,
preferences jsonb DEFAULT '{}'::jsonb NOT NULL,
version integer DEFAULT 1 NOT NULL
~~~

- `faculty_profile_details_pkey PRIMARY KEY (staff_id)`
- `faculty_profile_details_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES akus.staff_members(id)`

### idempotency_records

~~~sql
staff_id uuid NOT NULL,
operation akus.nonempty NOT NULL,
key akus.nonempty NOT NULL,
fingerprint character(64) NOT NULL,
result jsonb NOT NULL,
authorization_hash text
~~~

- `idempotency_records_pkey PRIMARY KEY (staff_id, operation, key)`
- `idempotency_records_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES akus.staff_members(id)`

### import_batches

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
actor_id uuid NOT NULL,
kind akus.nonempty NOT NULL,
file_hash text NOT NULL,
status text NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
committed_at timestamp with time zone,
version integer DEFAULT 1 NOT NULL,
new_annual integer,
new_subject integer,
revised_annual integer,
revised_subject integer,
commit_error text,
CONSTRAINT import_batches_status_check CHECK ((status = ANY (ARRAY['UPLOADED'::text, 'PARSED'::text, 'VALIDATED'::text, 'VALIDATION_FAILED'::text, 'AWAITING_CONFIRMATION'::text, 'COMMITTING'::text, 'COMMITTED'::text, 'COMMIT_FAILED'::text])))
~~~

- `import_batches_actor_id_kind_file_hash_key UNIQUE (actor_id, kind, file_hash)`
- `import_batches_pkey PRIMARY KEY (id)`
- `import_batches_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES akus.staff_members(id)`
- `CREATE TRIGGER import_status AFTER INSERT OR UPDATE OF status ON akus.import_batches FOR EACH ROW EXECUTE FUNCTION akus.record_import_status();`

### import_rows

~~~sql
batch_id uuid NOT NULL,
row_number integer NOT NULL,
"values" jsonb NOT NULL,
errors jsonb DEFAULT '[]'::jsonb NOT NULL,
outcome akus.nonempty NOT NULL,
preview_version integer
~~~

- `import_rows_pkey PRIMARY KEY (batch_id, row_number)`
- `import_rows_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES akus.import_batches(id)`

### import_status_history

~~~sql
sequence bigint NOT NULL,
batch_id uuid NOT NULL,
status text NOT NULL,
recorded_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL
~~~

- `import_status_history_pkey PRIMARY KEY (sequence)`
- `import_status_history_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES akus.import_batches(id)`
- `CREATE INDEX import_status_by_batch ON akus.import_status_history USING btree (batch_id, sequence);`

### integrity_reviews

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
application_id uuid NOT NULL,
prior_review_id uuid NOT NULL,
previous_status akus.nonempty NOT NULL,
status text DEFAULT 'PENDING'::text NOT NULL,
reason akus.nonempty NOT NULL,
version integer DEFAULT 1 NOT NULL,
suspended_annual_credit uuid,
CONSTRAINT integrity_resolution CHECK ((status = ANY (ARRAY['PENDING'::text, 'UPHELD'::text, 'INVALIDATED'::text])))
~~~

- `integrity_reviews_application_id_prior_review_id_key UNIQUE (application_id, prior_review_id)`
- `integrity_reviews_pkey PRIMARY KEY (id)`
- `integrity_reviews_application_id_fkey FOREIGN KEY (application_id) REFERENCES akus.nptel_applications(id)`
- `integrity_reviews_prior_review_id_fkey FOREIGN KEY (prior_review_id) REFERENCES akus.prior_course_outcome_reviews(id)`
- `integrity_reviews_suspended_annual_credit_fkey FOREIGN KEY (suspended_annual_credit) REFERENCES akus.annual_compliance_credits(certificate_id)`

### migration_history

~~~sql
id text NOT NULL,
checksum character(64) NOT NULL,
applied_at timestamp with time zone DEFAULT now() NOT NULL
~~~

- `migration_history_pkey PRIMARY KEY (id)`

### notification_deliveries

~~~sql
notification_id uuid NOT NULL,
delivered_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL
~~~

- `notification_deliveries_pkey PRIMARY KEY (notification_id)`
- `notification_deliveries_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES akus.notifications(id)`

### notifications

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
staff_id uuid NOT NULL,
event_key akus.nonempty NOT NULL,
message akus.nonempty NOT NULL,
path text NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
read_at timestamp with time zone,
retry_after timestamp with time zone,
delivery_attempts integer DEFAULT 0 NOT NULL
~~~

- `notifications_pkey PRIMARY KEY (id)`
- `notifications_staff_id_event_key_key UNIQUE (staff_id, event_key)`
- `notifications_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES akus.staff_members(id)`
- `CREATE INDEX pending_notification_delivery ON akus.notifications USING btree (retry_after) WHERE (retry_after IS NOT NULL);`
- `CREATE TRIGGER deliver_to_inbox AFTER INSERT ON akus.notifications FOR EACH ROW EXECUTE FUNCTION akus.deliver_new_notification();`

### nptel_applications

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
staff_id uuid NOT NULL,
employment_id uuid NOT NULL,
offering_id uuid NOT NULL,
canonical_id uuid NOT NULL,
origin_department_id uuid NOT NULL,
responsible_department_id uuid NOT NULL,
academic_year_id uuid NOT NULL,
purpose akus.nonempty NOT NULL,
share_scores boolean NOT NULL,
emerging boolean DEFAULT false NOT NULL,
status text DEFAULT 'DRAFT'::text NOT NULL,
attempt_closed boolean DEFAULT false NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
submitted_at timestamp with time zone,
metadata_version integer,
version integer DEFAULT 1 NOT NULL,
CONSTRAINT nptel_applications_status_check CHECK ((status = ANY (ARRAY['DRAFT'::text, 'PENDING_DRC_REVIEW'::text, 'PENDING_HOD_REVIEW'::text, 'APPROVED'::text, 'REJECTED'::text, 'WITHDRAWN'::text, 'CLOSED_SEPARATION'::text, 'INTEGRITY_REVIEW'::text])))
~~~

- `nptel_applications_pkey PRIMARY KEY (id)`
- `nptel_applications_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES akus.academic_years(id)`
- `nptel_applications_employment_id_staff_id_fkey FOREIGN KEY (employment_id, staff_id) REFERENCES akus.employment_periods(id, staff_id)`
- `nptel_applications_offering_id_canonical_id_fkey FOREIGN KEY (offering_id, canonical_id) REFERENCES akus.course_offerings(id, canonical_id) ON UPDATE CASCADE`
- `nptel_applications_offering_id_metadata_version_fkey FOREIGN KEY (offering_id, metadata_version) REFERENCES akus.course_metadata_versions(offering_id, version)`
- `nptel_applications_origin_department_id_fkey FOREIGN KEY (origin_department_id) REFERENCES akus.departments(id)`
- `nptel_applications_responsible_department_id_fkey FOREIGN KEY (responsible_department_id) REFERENCES akus.departments(id)`
- `CREATE INDEX departmental_queue ON akus.nptel_applications USING btree (responsible_department_id, status);`
- `CREATE INDEX faculty_year_applications ON akus.nptel_applications USING btree (staff_id, academic_year_id);`
- `CREATE UNIQUE INDEX one_active_attempt ON akus.nptel_applications USING btree (staff_id, canonical_id) WHERE ((status = ANY (ARRAY['PENDING_DRC_REVIEW'::text, 'PENDING_HOD_REVIEW'::text, 'APPROVED'::text, 'INTEGRITY_REVIEW'::text])) AND (NOT attempt_closed));`
- `CREATE TRIGGER enforce_historical_repeat BEFORE UPDATE OF status ON akus.nptel_applications FOR EACH ROW EXECUTE FUNCTION akus.check_repeat_history();`
- `CREATE TRIGGER preserve_origin BEFORE UPDATE OF responsible_department_id ON akus.nptel_applications FOR EACH ROW EXECUTE FUNCTION akus.capture_transfer();`
- `CREATE TRIGGER prevent_unresolved_repeat BEFORE UPDATE OF status ON akus.nptel_applications FOR EACH ROW EXECUTE FUNCTION akus.guard_unresolved_attempt();`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.nptel_applications FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`
- `CREATE TRIGGER validate_final_review BEFORE UPDATE OF status ON akus.nptel_applications FOR EACH ROW EXECUTE FUNCTION akus.validate_review_transition();`

### oidc_attempts

~~~sql
state_hash character(64) NOT NULL,
browser_hash character(64) NOT NULL,
nonce text NOT NULL,
verifier text NOT NULL,
expires_at timestamp with time zone NOT NULL
~~~

- `oidc_attempts_pkey PRIMARY KEY (state_hash)`

### participation_evidence

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
application_id uuid NOT NULL,
kind text NOT NULL,
file_id uuid NOT NULL,
actual_date date NOT NULL,
note akus.nonempty NOT NULL,
recorded_by uuid NOT NULL,
recorded_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
CONSTRAINT participation_evidence_kind_check CHECK ((kind = ANY (ARRAY['ENROLLMENT'::text, 'EXAM_REGISTRATION'::text, 'ACTUAL_EXAM'::text, 'RESCHEDULE'::text])))
~~~

- `participation_evidence_application_id_kind_file_id_key UNIQUE (application_id, kind, file_id)`
- `participation_evidence_pkey PRIMARY KEY (id)`
- `participation_evidence_application_id_fkey FOREIGN KEY (application_id) REFERENCES akus.nptel_applications(id)`
- `participation_evidence_file_id_fkey FOREIGN KEY (file_id) REFERENCES akus.evidence_files(id)`
- `participation_evidence_recorded_by_fkey FOREIGN KEY (recorded_by) REFERENCES akus.staff_members(id)`
- `CREATE INDEX application_participation_documents ON akus.participation_evidence USING btree (application_id, recorded_at);`
- `CREATE TRIGGER immutable_participation_document BEFORE DELETE OR UPDATE OR TRUNCATE ON akus.participation_evidence FOR EACH STATEMENT EXECUTE FUNCTION akus.reject_history_edit();`

### prior_course_outcome_reviews

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
staff_id uuid NOT NULL,
canonical_id uuid NOT NULL,
application_id uuid,
department_id uuid NOT NULL,
claim akus.nonempty NOT NULL,
source akus.nonempty NOT NULL,
status text DEFAULT 'PENDING'::text NOT NULL,
version integer DEFAULT 1 NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
CONSTRAINT prior_course_outcome_reviews_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'VERIFIED_FAILURE'::text, 'VERIFIED_UNCERTIFIED'::text, 'VERIFIED_CERTIFICATE'::text, 'REJECTED'::text])))
~~~

- `prior_course_outcome_reviews_pkey PRIMARY KEY (id)`
- `prior_course_outcome_reviews_application_id_fkey FOREIGN KEY (application_id) REFERENCES akus.nptel_applications(id)`
- `prior_course_outcome_reviews_canonical_id_fkey FOREIGN KEY (canonical_id) REFERENCES akus.canonical_courses(id)`
- `prior_course_outcome_reviews_department_id_fkey FOREIGN KEY (department_id) REFERENCES akus.departments(id)`
- `prior_course_outcome_reviews_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES akus.staff_members(id)`

### profile_change_requests

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
staff_id uuid NOT NULL,
department_id uuid,
field text NOT NULL,
old_value akus.nonempty NOT NULL,
new_value akus.nonempty NOT NULL,
reason akus.nonempty NOT NULL,
status text DEFAULT 'PENDING_HOD'::text NOT NULL,
version integer DEFAULT 1 NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
effective_date date DEFAULT akus.today(),
source akus.nonempty,
applied_event_id uuid,
CONSTRAINT profile_change_requests_field_check CHECK ((field = ANY (ARRAY['name'::text, 'employee_id'::text, 'designation'::text, 'official_email'::text, 'department'::text, 'teaching'::text, 'employment'::text]))),
CONSTRAINT profile_change_requests_status_check CHECK ((status = ANY (ARRAY['PENDING_HOD'::text, 'PENDING_ADMIN'::text, 'APPLIED'::text, 'REJECTED'::text])))
~~~

- `profile_change_requests_pkey PRIMARY KEY (id)`
- `profile_change_requests_applied_event_id_fkey FOREIGN KEY (applied_event_id) REFERENCES akus.audit_events(id)`
- `profile_change_requests_department_id_fkey FOREIGN KEY (department_id) REFERENCES akus.departments(id)`
- `profile_change_requests_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES akus.staff_members(id)`
- `CREATE TRIGGER route_profile_notice AFTER INSERT OR UPDATE OF status ON akus.profile_change_requests FOR EACH ROW EXECUTE FUNCTION akus.on_profile_review();`

### quota_reservations

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
application_id uuid NOT NULL,
quota_id uuid NOT NULL,
state text NOT NULL,
held_at timestamp with time zone DEFAULT now() NOT NULL,
changed_at timestamp with time zone DEFAULT now() NOT NULL,
CONSTRAINT quota_reservations_state_check CHECK ((state = ANY (ARRAY['HELD'::text, 'CONFIRMED'::text, 'CONSUMED'::text, 'RELEASED'::text])))
~~~

- `quota_reservations_application_id_key UNIQUE (application_id)`
- `quota_reservations_pkey PRIMARY KEY (id)`
- `quota_reservations_application_id_fkey FOREIGN KEY (application_id) REFERENCES akus.nptel_applications(id)`
- `quota_reservations_quota_id_fkey FOREIGN KEY (quota_id) REFERENCES akus.department_offering_quotas(id)`
- `CREATE INDEX counted_reservations ON akus.quota_reservations USING btree (quota_id, state) WHERE (state <> 'RELEASED'::text);`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.quota_reservations FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`

### report_capture_queue

~~~sql
transaction_id bigint NOT NULL
~~~

- `report_capture_queue_pkey PRIMARY KEY (transaction_id)`
- `CREATE CONSTRAINT TRIGGER record_committed_report AFTER INSERT ON akus.report_capture_queue DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION akus.flush_report_capture();`

### report_snapshots

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
department_id uuid NOT NULL,
academic_year_id uuid NOT NULL,
captured_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
metrics jsonb NOT NULL,
policy_version akus.nonempty DEFAULT '2026-12-03'::text NOT NULL
~~~

- `report_snapshots_pkey PRIMARY KEY (id)`
- `report_snapshots_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES akus.academic_years(id)`
- `report_snapshots_department_id_fkey FOREIGN KEY (department_id) REFERENCES akus.departments(id)`
- `CREATE INDEX snapshot_scope ON akus.report_snapshots USING btree (department_id, academic_year_id, captured_at DESC);`
- `CREATE TRIGGER immutable_reports BEFORE DELETE OR UPDATE OR TRUNCATE ON akus.report_snapshots FOR EACH STATEMENT EXECUTE FUNCTION akus.reject_history_edit();`

### role_appointments

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
staff_id uuid NOT NULL,
employment_id uuid NOT NULL,
role akus.role_code NOT NULL,
department_id uuid,
start_date date NOT NULL,
end_date date,
source akus.nonempty NOT NULL,
CONSTRAINT role_appointments_check CHECK ((end_date >= start_date)),
CONSTRAINT role_appointments_check1 CHECK (((role = ANY (ARRAY['HOD'::akus.role_code, 'DRC_HEAD'::akus.role_code, 'FACULTY'::akus.role_code])) = (department_id IS NOT NULL)))
~~~

- `role_appointments_department_id_role_daterange_excl EXCLUDE USING gist (department_id WITH =, role WITH =, daterange(start_date, end_date, '[)'::text) WITH &&) WHERE ((role = ANY (ARRAY['DRC_HEAD'::akus.role_code, 'HOD'::akus.role_code])))`
- `role_appointments_pkey PRIMARY KEY (id)`
- `role_appointments_staff_id_daterange_excl EXCLUDE USING gist (staff_id WITH =, daterange(start_date, end_date, '[)'::text) WITH &&) WHERE ((role = ANY (ARRAY['DRC_HEAD'::akus.role_code, 'HOD'::akus.role_code])))`
- `role_appointments_staff_id_role_daterange_excl EXCLUDE USING gist (staff_id WITH =, role WITH =, daterange(start_date, end_date, '[)'::text) WITH &&)`
- `role_appointments_department_id_fkey FOREIGN KEY (department_id) REFERENCES akus.departments(id)`
- `role_appointments_employment_id_staff_id_fkey FOREIGN KEY (employment_id, staff_id) REFERENCES akus.employment_periods(id, staff_id)`

### separation_cases

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
application_id uuid NOT NULL,
separation_date date NOT NULL,
basis akus.nonempty NOT NULL,
status text DEFAULT 'PENDING'::text NOT NULL,
version integer DEFAULT 1 NOT NULL,
CONSTRAINT separation_cases_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'RELEASED'::text, 'RETAINED'::text])))
~~~

- `separation_cases_application_id_key UNIQUE (application_id)`
- `separation_cases_pkey PRIMARY KEY (id)`
- `separation_cases_application_id_fkey FOREIGN KEY (application_id) REFERENCES akus.nptel_applications(id)`

### separation_snapshots

~~~sql
employment_id uuid NOT NULL,
effective_date date NOT NULL,
recorded_at timestamp with time zone DEFAULT now() NOT NULL,
annual jsonb NOT NULL,
subjects jsonb NOT NULL
~~~

- `separation_snapshots_pkey PRIMARY KEY (employment_id)`
- `separation_snapshots_employment_id_fkey FOREIGN KEY (employment_id) REFERENCES akus.employment_periods(id)`

### sessions

~~~sql
token_hash character(64) NOT NULL,
staff_id uuid NOT NULL,
csrf text NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
expires_at timestamp with time zone NOT NULL,
revoked_at timestamp with time zone
~~~

- `sessions_pkey PRIMARY KEY (token_hash)`
- `sessions_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES akus.staff_members(id)`
- `CREATE INDEX sessions_by_owner ON akus.sessions USING btree (staff_id) WHERE (revoked_at IS NULL);`

### staff_members

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
employee_id akus.nonempty NOT NULL,
name akus.nonempty NOT NULL,
official_email text NOT NULL,
designation akus.nonempty NOT NULL,
provisioned boolean DEFAULT true NOT NULL,
version integer DEFAULT 1 NOT NULL,
CONSTRAINT staff_members_official_email_check CHECK (((official_email = lower(TRIM(BOTH FROM official_email))) AND (official_email ~ '^[^@[:space:]]+@cmrit[.]ac[.]in$'::text)))
~~~

- `staff_members_employee_id_key UNIQUE (employee_id)`
- `staff_members_official_email_key UNIQUE (official_email)`
- `staff_members_pkey PRIMARY KEY (id)`

### subject_obligations

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
staff_id uuid NOT NULL,
employment_id uuid NOT NULL,
subject_id uuid NOT NULL,
first_assignment_id uuid NOT NULL,
start_date date NOT NULL,
deadline date GENERATED ALWAYS AS (((start_date + '2 years'::interval))::date) STORED,
applicable boolean DEFAULT true NOT NULL
~~~

- `subject_obligations_employment_id_subject_id_key UNIQUE (employment_id, subject_id)`
- `subject_obligations_pkey PRIMARY KEY (id)`
- `subject_obligations_employment_id_staff_id_fkey FOREIGN KEY (employment_id, staff_id) REFERENCES akus.employment_periods(id, staff_id)`
- `subject_obligations_first_assignment_id_fkey FOREIGN KEY (first_assignment_id) REFERENCES akus.teaching_assignments(id)`
- `subject_obligations_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES akus.canonical_subjects(id)`
- `CREATE TRIGGER queue_report AFTER INSERT OR DELETE OR UPDATE ON akus.subject_obligations FOR EACH STATEMENT EXECUTE FUNCTION akus.enqueue_report_capture();`

### teaching_assignments

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
staff_id uuid NOT NULL,
employment_id uuid NOT NULL,
department_id uuid NOT NULL,
subject_id uuid NOT NULL,
academic_year_id uuid NOT NULL,
start_date date NOT NULL,
end_date date,
source akus.nonempty NOT NULL,
version integer DEFAULT 1 NOT NULL,
CONSTRAINT teaching_assignments_check CHECK ((end_date >= start_date))
~~~

- `teaching_assignments_pkey PRIMARY KEY (id)`
- `teaching_assignments_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES akus.academic_years(id)`
- `teaching_assignments_department_id_fkey FOREIGN KEY (department_id) REFERENCES akus.departments(id)`
- `teaching_assignments_employment_id_staff_id_fkey FOREIGN KEY (employment_id, staff_id) REFERENCES akus.employment_periods(id, staff_id)`
- `teaching_assignments_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES akus.canonical_subjects(id)`

### transfer_snapshots

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
application_id uuid NOT NULL,
department_id uuid NOT NULL,
recorded_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
details jsonb NOT NULL,
timeline jsonb NOT NULL
~~~

- `transfer_snapshots_pkey PRIMARY KEY (id)`
- `transfer_snapshots_application_id_fkey FOREIGN KEY (application_id) REFERENCES akus.nptel_applications(id)`
- `transfer_snapshots_department_id_fkey FOREIGN KEY (department_id) REFERENCES akus.departments(id)`
- `CREATE TRIGGER immutable_transfer BEFORE DELETE OR UPDATE OR TRUNCATE ON akus.transfer_snapshots FOR EACH STATEMENT EXECUTE FUNCTION akus.reject_history_edit();`
- `CREATE TRIGGER notify_application_transfer AFTER INSERT ON akus.transfer_snapshots FOR EACH ROW EXECUTE FUNCTION akus.on_transfer_snapshot();`

### withdrawal_reviews

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
application_id uuid NOT NULL,
requested_on date NOT NULL,
declared_enrollment date,
commencement_at_request date,
reason akus.nonempty NOT NULL,
status text DEFAULT 'PENDING'::text NOT NULL,
version integer DEFAULT 1 NOT NULL,
CONSTRAINT withdrawal_reviews_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'RELEASED'::text, 'RETAINED'::text])))
~~~

- `withdrawal_reviews_application_id_key UNIQUE (application_id)`
- `withdrawal_reviews_pkey PRIMARY KEY (id)`
- `withdrawal_reviews_application_id_fkey FOREIGN KEY (application_id) REFERENCES akus.nptel_applications(id)`

### work_items

~~~sql
id uuid DEFAULT gen_random_uuid() NOT NULL,
job_type akus.nonempty NOT NULL,
resource_id uuid,
idempotency_key akus.nonempty NOT NULL,
status text DEFAULT 'PENDING'::text NOT NULL,
available_at timestamp with time zone DEFAULT now() NOT NULL,
attempts integer DEFAULT 0 NOT NULL,
completed_at timestamp with time zone,
last_safe_error text,
CONSTRAINT work_items_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'COMPLETED'::text, 'FAILED'::text])))
~~~

- `work_items_idempotency_key_key UNIQUE (idempotency_key)`
- `work_items_pkey PRIMARY KEY (id)`
- `CREATE INDEX pending_jobs ON akus.work_items USING btree (available_at) WHERE (status = 'PENDING'::text);`

## Read models and stored routines

Views are scoped in API queries. Use the most recent defining migration for the body.

- `annual_progress` — migrations 002, 024.
- `certificate_review_files` — migrations 029.
- `current_authority` — migrations 001.
- `current_employment` — migrations 001.
- `departmental_metrics` — migrations 005, 011.
- `eligible_annual_dates` — migrations 024.
- `employment_eligible_certificates` — migrations 024.
- `profile_correction_events` — migrations 022.
- `qualifying_teaching` — migrations 015.
- `quota_usage` — migrations 002.
- `recipient_notifications` — migrations 025.
- `reporting_annual_obligations` — migrations 020.
- `reporting_staff_years` — migrations 011, 024.
- `reporting_subject_obligations` — migrations 020.
- `subject_progress` — migrations 002, 015, 024.
- `timely_certificate_files` — migrations 018.

| Routine and arguments | Return type | Defining/revising migration |
|---|---|---|
| `amend_mapping(p_actor uuid, p_cert uuid, p_obligation uuid, p_active boolean, p_reason akus.nonempty, p_version integer, p_request text)` | `akus.certificate_subject_mappings` | 008 |
| `authorize_year_activation(p_actor uuid, p_year uuid, p_version integer, p_reason text, p_request text)` | `akus.academic_years` | 017 |
| `capture_report_changes()` | `void` | 011 |
| `capture_transfer()` | `trigger` | 008 |
| `case_access(p_actor uuid, p_applicant uuid, p_department uuid, p_action text)` | `boolean` | 010 |
| `change_appointment(p_actor uuid, p_staff uuid, p_role akus.role_code, p_dep uuid, p_start date, p_end date, p_source akus.nonempty, p_request text)` | `akus.role_appointments` | 007 |
| `check_repeat_history()` | `trigger` | 006 |
| `correct_course_identity(p_actor uuid, p_offering uuid, p_expected uuid, p_reference akus.nonempty, p_reason akus.nonempty, p_request text)` | `akus.course_offerings` | 023 |
| `correct_employment_period(p_actor uuid, p_id uuid, p_version integer, p_join date, p_end date, p_source akus.nonempty, p_request text)` | `akus.employment_periods` | 024 |
| `decide_application(p_actor uuid, p_id uuid, p_version integer, p_decision text, p_reason akus.nonempty, p_request text)` | `akus.nptel_applications` | 003, 012 |
| `decide_certificate(p_actor uuid, p_id uuid, p_version integer, p_approve boolean, p_checks jsonb, p_mappings jsonb, p_reason akus.nonempty, p_request text)` | `akus.certificate_submissions` | 004, 009 |
| `decide_extension(p_actor uuid, p_id uuid, p_version integer, p_approve boolean, p_date date, p_reason akus.nonempty, p_request text)` | `akus.extension_requests` | 004 |
| `decide_profile_change(p_actor uuid, p_id uuid, p_version integer, p_approve boolean, p_reason akus.nonempty, p_request text, p_change uuid)` | `akus.profile_change_requests` | 021, 022 |
| `decide_profile_change(p_actor uuid, p_id uuid, p_version integer, p_approve boolean, p_reason akus.nonempty, p_request text)` | `akus.profile_change_requests` | 021, 022 |
| `deliver_new_notification()` | `trigger` | 025 |
| `deliver_notification(p_id uuid)` | `void` | 025 |
| `enqueue_report_capture()` | `trigger` | 011 |
| `fail(p_message text, p_code text DEFAULT 'P0409'::text)` | `void` | 003 |
| `flush_report_capture()` | `trigger` | 011 |
| `guard_unresolved_attempt()` | `trigger` | 008 |
| `historical_submission_allowed(p_actor uuid, p_application uuid, p_exam date)` | `boolean` | 019 |
| `make_delegation(p_actor uuid, p_appointment uuid, p_delegate uuid, p_start date, p_end date, p_actions text[], p_reason akus.nonempty, p_request text)` | `akus.authority_delegations` | 007 |
| `notify_profile_reviewer(r akus.profile_change_requests)` | `void` | 028 |
| `notify_reviewers(p_department uuid, p_role akus.role_code[], p_action text, p_owner uuid, p_event text, p_message text, p_suffix text)` | `void` | 016 |
| `on_profile_review()` | `trigger` | 028 |
| `on_transfer_snapshot()` | `trigger` | 028 |
| `queue_academic_notification()` | `trigger` | 016 |
| `reconcile_academic_jobs()` | `text` | See ALTER/rename history |
| `reconcile_calendar()` | `void` | 017 |
| `reconcile_completion_and_obligations()` | `void` | See ALTER/rename history |
| `reconcile_due_work()` | `void` | 005, 028 |
| `reconcile_inbox_and_academics()` | `text` | See ALTER/rename history |
| `reconcile_obligations()` | `void` | 003, 015, 024 |
| `reconcile_review_notices()` | `void` | 026 |
| `record_event(p_actor uuid, p_role akus.role_code, p_appointment uuid, p_dep uuid, p_resource text, p_id uuid, p_event text, p_old jsonb, p_new jsonb, p_reason text, p_request text)` | `void` | 003 |
| `record_import_status()` | `trigger` | 027 |
| `record_participation_document(p_actor uuid, p_id uuid, p_version integer, p_file uuid, p_kind text, p_date date, p_reason akus.nonempty, p_request text)` | `akus.participation_evidence` | 012 |
| `reject_history_edit()` | `trigger` | 001 |
| `replace_certificate(p_actor uuid, p_id uuid, p_version integer, p_file uuid, p_url akus.nonempty, p_holder akus.nonempty, p_title akus.nonempty, p_score numeric, p_classification akus.nonempty, p_exam date, p_issued date, p_reason akus.nonempty, p_request text)` | `akus.certificate_submissions` | 029 |
| `request_extension(p_actor uuid, p_id uuid, p_version integer, p_date date, p_reason akus.nonempty, p_request text)` | `akus.extension_requests` | 004 |
| `request_withdrawal(p_actor uuid, p_id uuid, p_version integer, p_reason akus.nonempty, p_request text)` | `akus.nptel_applications` | 013 |
| `resolve_integrity(p_actor uuid, p_case uuid, p_version integer, p_uphold boolean, p_basis akus.nonempty, p_request text)` | `akus.integrity_reviews` | 010 |
| `resolve_withdrawal(p_actor uuid, p_case uuid, p_version integer, p_release boolean, p_start date, p_reason akus.nonempty, p_request text)` | `akus.withdrawal_reviews` | 013 |
| `review_permissions(p_actor uuid, p_department uuid)` | `TABLE(action text, role akus.role_code)` | 010 |
| `reviewer(p_actor uuid, p_dept uuid, p_roles akus.role_code[], p_action text)` | `TABLE(appointment_id uuid, actor_role akus.role_code, delegation_id uuid)` | 003 |
| `revise_teaching(p_actor uuid, p_id uuid, p_version integer, p_action text, p_subject uuid, p_start date, p_end date, p_source akus.nonempty, p_request text)` | `akus.teaching_assignments` | 015 |
| `run_reconciliation()` | `text` | 017, 025, 026, 028 |
| `separate_staff(p_actor uuid, p_staff uuid, p_date date, p_version integer, p_reason akus.nonempty, p_request text)` | `akus.staff_members` | 006 |
| `submit_application(p_actor uuid, p_id uuid, p_version integer, p_request text)` | `akus.nptel_applications` | 003, 016 |
| `suspend_repeat_recognition(p_application uuid, p_review uuid, p_actor uuid, p_reason akus.nonempty, p_request text)` | `akus.integrity_reviews` | 010 |
| `today()` | `date` | 001 |
| `validate_certificate_file_change()` | `trigger` | 018, 029 |
| `validate_review_transition()` | `trigger` | 016 |
| `version_employment_period()` | `trigger` | 024 |
| `withdraw_application(p_actor uuid, p_id uuid, p_version integer, p_reason akus.nonempty, p_request text)` | `akus.nptel_applications` | 006 |

Follow submit_application and the locked quota row for final-seat contention. Follow review_permissions, reviewer and case_access for current authority. Start annual reporting at annual_progress, and subject reporting at subject_progress. Read transfer_snapshots for originating-department historical access. For request replay see routes.ts. For storage-key/hash reconciliation see scripts/recovery.ts.

## Migration 030

Deployed on 26 December 2026.

| Object | Effect |
|---|---|
| `keep_declared_enrollment` | A declared enrollment date can be corrected but not cleared, so the seat of an enrolled withdrawal is still reviewed. |
| `prevent_duplicate_teaching` | Refuses a second allocation of the same person, subject, department and year over the same dates. |
| `retain_faculty_role` | A DRC Head also holds a Faculty appointment, so ending the office never leaves the person without a role. |
| `reassess_obligations` | Removes an obligation whose only basis was a mistaken appointment. Established duties remain. |
| `drc_unavailable`, `route_unreviewable_applications` | Sent a case to the HoD when the department's only DRC Head was acting as HoD or was the applicant. The move is audited. Changed by 031. |
| `waiting_reviews` | View of every open academic case with the office that must act. My tasks and reviewer notices read it. |
| `notify_course_history`, `notify_authority_change` | Notices for suspended courses, prior outcomes, appointments and delegations. |
| `apply_import_row`, `apply_import_rows` | Validate and store a whole import in one call with a result per row. |
| `discard_expired_records` | Removes replay records and completed background jobs after 7 days, and sessions 30 days after they expire. |
| `idempotency_records.created_at` | Supports that retention. |

## Migration 031, not yet deployed

Recorded on 30 December 2026. The live ledger has 30 entries until the owner approves deployment. No table or column changes. Status codes stay: `PENDING_DRC_REVIEW` waits for the DRC Head or the HoD, `PENDING_HOD_REVIEW` for the HoD alone.

| Object | Effect |
|---|---|
| `decide_application` | One approval by the DRC Head or the HoD completes the decision and confirms the seat. Either can reject an approved application. |
| `resolve_withdrawal` | Either decides the seat. The decision can be changed later. A released seat is taken back only while one is free. |
| `resolve_integrity`, `suspend_repeat_recognition`, `decide_profile_change` | Open to both reviewers. Admin still applies a correction. |
| `leads_drc`, `route_unreviewable_applications` | An application goes to the HoD alone only while its applicant is the DRC Head of the department. `drc_unavailable` is removed. |
| `waiting_reviews`, `notify_profile_reviewer` | Every waiting case is a task and a notice for both. |
| `last_decision` | The latest decision on a record: who, in which office, when and why. |
| `inform_other_reviewer` | Trigger on `audit_events`. Tells the other reviewer who decided and what, and closes their open notice about the case. |

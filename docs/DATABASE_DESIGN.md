# DATABASE DESIGN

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

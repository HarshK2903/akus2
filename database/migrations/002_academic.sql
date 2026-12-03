CREATE TABLE canonical_courses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), normalized_title nonempty UNIQUE NOT NULL, title nonempty NOT NULL);
CREATE TABLE course_offerings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), canonical_id uuid NOT NULL REFERENCES canonical_courses,
 provider nonempty NOT NULL, external_id nonempty NOT NULL, url nonempty NOT NULL, weeks integer CHECK(weeks>0),
 start_date date, end_date date, scheduled_exam date, eligible boolean NOT NULL DEFAULT false, metadata_version integer NOT NULL DEFAULT 1,
 UNIQUE(provider,external_id), UNIQUE(id,canonical_id)
);
CREATE TABLE course_metadata_versions (
 offering_id uuid NOT NULL REFERENCES course_offerings, version integer NOT NULL, source nonempty NOT NULL, payload jsonb NOT NULL,
 retrieved_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(offering_id,version)
);
CREATE TABLE department_quota_policies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), department_id uuid NOT NULL REFERENCES departments, academic_year_id uuid NOT NULL REFERENCES academic_years,
 seat_limit integer NOT NULL CHECK(seat_limit>=0), version integer NOT NULL DEFAULT 1, UNIQUE(department_id,academic_year_id)
);
CREATE TABLE department_offering_quotas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), department_id uuid NOT NULL REFERENCES departments, offering_id uuid NOT NULL REFERENCES course_offerings,
 origin_year_id uuid NOT NULL REFERENCES academic_years, policy_id uuid NOT NULL REFERENCES department_quota_policies,
 seat_limit integer NOT NULL CHECK(seat_limit>=0), version integer NOT NULL DEFAULT 1, UNIQUE(department_id,offering_id)
);
CREATE TABLE nptel_applications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL, employment_id uuid NOT NULL,
 offering_id uuid NOT NULL, canonical_id uuid NOT NULL, origin_department_id uuid NOT NULL REFERENCES departments, responsible_department_id uuid NOT NULL REFERENCES departments,
 academic_year_id uuid NOT NULL REFERENCES academic_years, purpose nonempty NOT NULL, share_scores boolean NOT NULL, emerging boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED','REJECTED','WITHDRAWN','CLOSED_SEPARATION','INTEGRITY_REVIEW')),
 attempt_closed boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), submitted_at timestamptz,
 metadata_version integer, version integer NOT NULL DEFAULT 1,
 FOREIGN KEY(employment_id,staff_id) REFERENCES employment_periods(id,staff_id), FOREIGN KEY(offering_id,canonical_id) REFERENCES course_offerings(id,canonical_id),
 FOREIGN KEY(offering_id,metadata_version) REFERENCES course_metadata_versions(offering_id,version)
);
CREATE UNIQUE INDEX one_active_attempt ON nptel_applications(staff_id,canonical_id) WHERE status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED','INTEGRITY_REVIEW') AND NOT attempt_closed;
CREATE INDEX faculty_year_applications ON nptel_applications(staff_id,academic_year_id);
CREATE INDEX departmental_queue ON nptel_applications(responsible_department_id,status);
CREATE TABLE quota_reservations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), application_id uuid UNIQUE NOT NULL REFERENCES nptel_applications,
 quota_id uuid NOT NULL REFERENCES department_offering_quotas, state text NOT NULL CHECK(state IN ('HELD','CONFIRMED','CONSUMED','RELEASED')),
 held_at timestamptz NOT NULL DEFAULT now(), changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX counted_reservations ON quota_reservations(quota_id,state) WHERE state<>'RELEASED';
CREATE VIEW quota_usage AS SELECT q.*,count(r.id)::integer occupied,
 count(r.id) FILTER(WHERE state='HELD')::integer held,count(r.id) FILTER(WHERE state='CONFIRMED')::integer confirmed,count(r.id) FILTER(WHERE state='CONSUMED')::integer consumed,
 greatest(0,q.seat_limit-count(r.id))::integer available,greatest(0,count(r.id)-q.seat_limit)::integer over_capacity
 FROM department_offering_quotas q LEFT JOIN quota_reservations r ON r.quota_id=q.id AND r.state<>'RELEASED' GROUP BY q.id;
CREATE TABLE application_review_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), application_id uuid NOT NULL REFERENCES nptel_applications, required_role role_code NOT NULL,
 department_id uuid NOT NULL REFERENCES departments, opened_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz
);
CREATE UNIQUE INDEX one_open_task ON application_review_tasks(application_id) WHERE closed_at IS NULL;
CREATE TABLE course_participations (
 application_id uuid PRIMARY KEY REFERENCES nptel_applications, enrolled_on date, enrollment_verified boolean NOT NULL DEFAULT false,
 exam_registered boolean NOT NULL DEFAULT false, actual_exam date, score_sharing text NOT NULL DEFAULT 'UNKNOWN', outcome text NOT NULL DEFAULT 'UNKNOWN', version integer NOT NULL DEFAULT 1
);
CREATE TABLE completion_deadlines (
 application_id uuid PRIMARY KEY REFERENCES nptel_applications, original_date date NOT NULL, effective_date date NOT NULL, version integer NOT NULL DEFAULT 1
);
CREATE TABLE extension_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), application_id uuid NOT NULL REFERENCES completion_deadlines, previous_date date NOT NULL,
 requested_date date NOT NULL CHECK(requested_date>previous_date), reason nonempty NOT NULL, requested_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED','EXPIRED_UNDECIDED')), version integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX one_pending_extension ON extension_requests(application_id) WHERE status='PENDING';
CREATE TABLE evidence_files (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL REFERENCES staff_members, storage_key uuid UNIQUE NOT NULL,
 original_name nonempty NOT NULL, size bigint NOT NULL CHECK(size>0), sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
 scan_status text NOT NULL CHECK(scan_status IN ('CLEAN','QUARANTINED')), uploaded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE certificate_submissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), application_id uuid NOT NULL UNIQUE REFERENCES nptel_applications,
 status text NOT NULL DEFAULT 'PENDING_VERIFICATION' CHECK(status IN ('PENDING_VERIFICATION','VERIFIED','REJECTED','VERIFICATION_REVERSED')),
 version integer NOT NULL DEFAULT 1, evidence_version integer NOT NULL DEFAULT 1, submitted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE certificate_versions (
 certificate_id uuid NOT NULL REFERENCES certificate_submissions, version integer NOT NULL, file_id uuid NOT NULL REFERENCES evidence_files,
 verification_url nonempty NOT NULL, holder nonempty NOT NULL, title nonempty NOT NULL, score numeric(5,2) NOT NULL CHECK(score BETWEEN 0 AND 100),
 classification nonempty NOT NULL, actual_exam date NOT NULL, issued_on date NOT NULL CHECK(issued_on>=actual_exam), reason nonempty NOT NULL,
 recorded_by uuid NOT NULL REFERENCES staff_members, recorded_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(certificate_id,version)
);
CREATE TABLE certificate_subject_mappings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), certificate_id uuid NOT NULL REFERENCES certificate_submissions, obligation_id uuid NOT NULL REFERENCES subject_obligations,
 reason nonempty NOT NULL, reviewed_by uuid NOT NULL REFERENCES staff_members, active boolean NOT NULL DEFAULT true, UNIQUE(certificate_id,obligation_id)
);
CREATE TABLE annual_compliance_credits (
 certificate_id uuid PRIMARY KEY REFERENCES certificate_submissions, obligation_id uuid NOT NULL REFERENCES annual_obligations,
 canonical_id uuid NOT NULL REFERENCES canonical_courses, weeks integer NOT NULL CHECK(weeks>0), active boolean NOT NULL DEFAULT true
);
CREATE VIEW annual_progress AS SELECT a.*,CASE WHEN bool_or(c.weeks>=12) THEN 100 ELSE
 least(2,count(DISTINCT c.canonical_id) FILTER (WHERE c.weeks=4))*50 END::int AS percent
 FROM annual_obligations a LEFT JOIN annual_compliance_credits c ON c.obligation_id=a.id AND c.active GROUP BY a.id;
CREATE VIEW subject_progress AS SELECT s.*, EXISTS(SELECT FROM certificate_subject_mappings m
 JOIN certificate_submissions c ON c.id=m.certificate_id AND c.status='VERIFIED'
 JOIN certificate_versions v ON v.certificate_id=c.id AND v.version=c.evidence_version
 JOIN nptel_applications a ON a.id=c.application_id AND a.status IN ('APPROVED','CLOSED_SEPARATION') AND a.staff_id=s.staff_id
 WHERE m.obligation_id=s.id AND m.active AND v.score>=75 AND v.classification IN ('ELITE_SILVER','ELITE_GOLD')
 AND v.actual_exam<=s.deadline) AS satisfied FROM subject_obligations s;
CREATE TRIGGER immutable_evidence_versions BEFORE UPDATE OR DELETE OR TRUNCATE ON certificate_versions FOR EACH STATEMENT EXECUTE FUNCTION reject_history_edit();
CREATE TRIGGER immutable_metadata BEFORE UPDATE OR DELETE OR TRUNCATE ON course_metadata_versions FOR EACH STATEMENT EXECUTE FUNCTION reject_history_edit();

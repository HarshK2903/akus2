CREATE TABLE work_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), job_type nonempty NOT NULL, resource_id uuid, idempotency_key nonempty NOT NULL UNIQUE,
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','COMPLETED','FAILED')), available_at timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 0, completed_at timestamptz, last_safe_error text
);
CREATE INDEX pending_jobs ON work_items(available_at) WHERE status='PENDING';
CREATE TABLE report_snapshots (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),department_id uuid NOT NULL REFERENCES departments,academic_year_id uuid NOT NULL REFERENCES academic_years,
 captured_at timestamptz NOT NULL DEFAULT clock_timestamp(), metrics jsonb NOT NULL, policy_version nonempty NOT NULL DEFAULT '2026-12-03'
);
CREATE INDEX snapshot_scope ON report_snapshots(department_id,academic_year_id,captured_at DESC);
CREATE TABLE faculty_profile_details (staff_id uuid PRIMARY KEY REFERENCES staff_members, interests text NOT NULL DEFAULT '',skills text NOT NULL DEFAULT '',preferences jsonb NOT NULL DEFAULT '{}',version integer NOT NULL DEFAULT 1);
CREATE TABLE profile_change_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),staff_id uuid NOT NULL REFERENCES staff_members,department_id uuid REFERENCES departments,
 field text NOT NULL CHECK(field IN ('name','designation','official_email')),old_value nonempty NOT NULL,new_value nonempty NOT NULL,
 reason nonempty NOT NULL, status text NOT NULL DEFAULT 'PENDING_HOD' CHECK(status IN ('PENDING_HOD','PENDING_ADMIN','APPLIED','REJECTED')), version integer NOT NULL DEFAULT 1,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE import_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor_id uuid NOT NULL REFERENCES staff_members,kind nonempty NOT NULL,
 file_hash text NOT NULL,status text NOT NULL CHECK(status IN ('VALIDATION_FAILED','AWAITING_CONFIRMATION','COMMITTED')),
 created_at timestamptz NOT NULL DEFAULT now(),committed_at timestamptz,version integer NOT NULL DEFAULT 1,UNIQUE(actor_id,kind,file_hash)
);
CREATE TABLE import_rows(batch_id uuid NOT NULL REFERENCES import_batches,row_number integer NOT NULL,values jsonb NOT NULL,errors jsonb NOT NULL DEFAULT '[]',outcome nonempty NOT NULL,PRIMARY KEY(batch_id,row_number));
CREATE VIEW departmental_metrics AS
 SELECT d.id department_id,y.id academic_year_id,
 (SELECT count(*) FROM nptel_applications a WHERE a.responsible_department_id=d.id AND a.academic_year_id=y.id AND a.status<>'DRAFT') applications,
 (SELECT count(*) FROM nptel_applications a WHERE a.responsible_department_id=d.id AND a.academic_year_id=y.id AND a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW')) pending,
 (SELECT count(*) FROM annual_progress p WHERE p.academic_year_id=y.id AND EXISTS(SELECT FROM department_assignments da WHERE da.staff_id=p.staff_id AND da.department_id=d.id AND daterange(da.start_date,da.end_date,'[)') @> least(today(),y.end_date))) annual_required,
 (SELECT count(*) FROM annual_progress p WHERE p.academic_year_id=y.id AND p.percent=100 AND EXISTS(SELECT FROM department_assignments da WHERE da.staff_id=p.staff_id AND da.department_id=d.id AND daterange(da.start_date,da.end_date,'[)') @> least(today(),y.end_date))) annual_fulfilled,
 (SELECT count(*) FROM quota_reservations r JOIN department_offering_quotas q ON q.id=r.quota_id WHERE q.department_id=d.id AND q.origin_year_id=y.id AND r.state<>'RELEASED') occupied
 FROM departments d CROSS JOIN academic_years y;
CREATE FUNCTION reconcile_due_work() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM reconcile_obligations();
 UPDATE extension_requests x SET status='EXPIRED_UNDECIDED',version=x.version+1 FROM completion_deadlines d WHERE d.application_id=x.application_id AND x.status='PENDING' AND d.effective_date<today();
 UPDATE quota_reservations r SET state='CONSUMED',changed_at=clock_timestamp() FROM completion_deadlines d JOIN nptel_applications a ON a.id=d.application_id WHERE r.application_id=d.application_id AND r.state='CONFIRMED' AND d.effective_date<today() AND a.status='APPROVED';
 INSERT INTO notifications(staff_id,event_key,message,path)
 SELECT a.staff_id,a.id||':deadline:'||d.effective_date||':'||(d.effective_date-today()),'Completion deadline: '||d.effective_date,'/app/nptel/applications/'||a.id
 FROM nptel_applications a JOIN completion_deadlines d ON d.application_id=a.id WHERE a.status='APPROVED' AND NOT a.attempt_closed AND d.effective_date-today() IN (0,1,7,30) ON CONFLICT DO NOTHING;
 INSERT INTO notifications(staff_id,event_key,message,path)
 SELECT a.staff_id,a.id||':expired:'||d.effective_date,'The completion deadline has passed.','/app/nptel/applications/'||a.id
 FROM nptel_applications a JOIN completion_deadlines d ON d.application_id=a.id WHERE a.status='APPROVED' AND NOT a.attempt_closed AND d.effective_date<today() ON CONFLICT DO NOTHING;
 INSERT INTO notifications(staff_id,event_key,message,path)
 SELECT s.staff_id,s.id||':silver:'||s.deadline||':'||(s.deadline-today()),'Subject Silver deadline: '||s.deadline,'/app/nptel/compliance/subjects'
 FROM subject_progress s JOIN current_employment e ON e.id=s.employment_id WHERE NOT satisfied AND s.deadline-today() IN (0,1,7,30) ON CONFLICT DO NOTHING;
 DELETE FROM oidc_attempts WHERE expires_at<now();
END $$;

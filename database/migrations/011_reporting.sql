-- Attribute an obligation to the last official department held during its reporting year.
-- This keeps a separated faculty member in the denominator and counts a transfer once.
CREATE VIEW reporting_staff_years AS
 SELECT DISTINCT ON (a.staff_id,y.id) a.staff_id,y.id academic_year_id,a.department_id,a.employment_id
 FROM department_assignments a JOIN academic_years y
 ON y.start_date<=today() AND daterange(a.start_date,a.end_date,'[)') && daterange(y.start_date,least(today(),y.end_date),'[]')
 ORDER BY a.staff_id,y.id,a.start_date DESC,a.id;

CREATE OR REPLACE VIEW departmental_metrics AS
 SELECT d.id department_id,y.id academic_year_id,apps.applications,apps.pending,
 duties.annual_required,duties.annual_fulfilled,seats.occupied,
 subjects.subject_required,subjects.subject_fulfilled,apps.approved,apps.rejected,apps.certificates_pending,
 apps.overdue,subjects.subject_overdue
 FROM departments d CROSS JOIN academic_years y
 CROSS JOIN LATERAL (
  SELECT count(*) FILTER(WHERE a.status<>'DRAFT') applications,
   count(*) FILTER(WHERE a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW')) pending,
   count(*) FILTER(WHERE a.status='APPROVED') approved,count(*) FILTER(WHERE a.status='REJECTED') rejected,
   count(*) FILTER(WHERE c.status='PENDING_VERIFICATION') certificates_pending,
   count(*) FILTER(WHERE a.status='APPROVED' AND NOT a.attempt_closed AND deadline.effective_date<today() AND (c.id IS NULL OR c.status IN ('REJECTED','VERIFICATION_REVERSED'))) overdue
  FROM nptel_applications a LEFT JOIN certificate_submissions c ON c.application_id=a.id
  LEFT JOIN completion_deadlines deadline ON deadline.application_id=a.id WHERE a.responsible_department_id=d.id AND a.academic_year_id=y.id
 ) apps
 CROSS JOIN LATERAL (
  SELECT count(*) annual_required,count(*) FILTER(WHERE p.percent=100) annual_fulfilled FROM annual_progress p
  JOIN reporting_staff_years r ON r.staff_id=p.staff_id AND r.academic_year_id=p.academic_year_id
  WHERE p.academic_year_id=y.id AND r.department_id=d.id
 ) duties
 CROSS JOIN LATERAL (
  SELECT count(*) occupied FROM quota_reservations r JOIN department_offering_quotas q ON q.id=r.quota_id WHERE q.department_id=d.id AND q.origin_year_id=y.id AND r.state<>'RELEASED'
 ) seats
 CROSS JOIN LATERAL (
  SELECT count(*) subject_required,count(*) FILTER(WHERE p.satisfied) subject_fulfilled,
   count(*) FILTER(WHERE NOT p.satisfied AND p.deadline<least(today(),y.end_date,coalesce(e.separation_date-1,'infinity'::date))) subject_overdue
  FROM subject_progress p JOIN employment_periods e ON e.id=p.employment_id
  JOIN reporting_staff_years r ON r.staff_id=p.staff_id AND r.academic_year_id=y.id AND r.department_id=d.id
  WHERE p.start_date<=least(today(),y.end_date) AND daterange(e.joining_date,e.separation_date,'[)') && daterange(y.start_date,y.end_date,'[]')
 ) subjects;

CREATE FUNCTION capture_report_changes() RETURNS void LANGUAGE sql AS $$
 INSERT INTO report_snapshots(department_id,academic_year_id,metrics)
 SELECT m.department_id,m.academic_year_id,j.metrics FROM departmental_metrics m
 CROSS JOIN LATERAL (SELECT to_jsonb(m)-'department_id'-'academic_year_id' metrics) j
 WHERE j.metrics IS DISTINCT FROM (SELECT s.metrics FROM report_snapshots s WHERE s.department_id=m.department_id AND s.academic_year_id=m.academic_year_id ORDER BY s.captured_at DESC,s.id DESC LIMIT 1)
$$;
-- Queue one deferred capture per writing transaction, even for a multi-row import.
CREATE TABLE report_capture_queue(transaction_id bigint PRIMARY KEY);
CREATE FUNCTION enqueue_report_capture() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO report_capture_queue VALUES(txid_current()) ON CONFLICT DO NOTHING;
 RETURN NULL;
END $$;
CREATE FUNCTION flush_report_capture() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM capture_report_changes();
 DELETE FROM report_capture_queue WHERE transaction_id=NEW.transaction_id;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER record_committed_report AFTER INSERT ON report_capture_queue DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION flush_report_capture();
DO $$
DECLARE relation regclass;
BEGIN
 FOREACH relation IN ARRAY ARRAY['academic_years','departments','employment_periods','department_assignments','annual_obligations','annual_compliance_credits','subject_obligations','certificate_subject_mappings','certificate_submissions','course_offerings','nptel_applications','quota_reservations','completion_deadlines']::regclass[] LOOP
 EXECUTE format('CREATE TRIGGER queue_report AFTER INSERT OR UPDATE OR DELETE ON %s FOR EACH STATEMENT EXECUTE FUNCTION enqueue_report_capture()',relation);
 END LOOP;
END $$;
CREATE TRIGGER immutable_reports BEFORE UPDATE OR DELETE OR TRUNCATE ON report_snapshots FOR EACH STATEMENT EXECUTE FUNCTION reject_history_edit();
SELECT capture_report_changes();

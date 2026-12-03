ALTER TABLE academic_years ADD COLUMN activation_authorized_at timestamptz;

CREATE FUNCTION reconcile_calendar() RETURNS void LANGUAGE plpgsql AS $$
DECLARE pending academic_years; changed academic_years;
BEGIN
 FOR pending IN SELECT * FROM academic_years WHERE status='ACTIVE' AND end_date<today() FOR UPDATE LOOP
  UPDATE academic_years SET status='ENDED',version=version+1 WHERE id=pending.id RETURNING * INTO changed;
  PERFORM record_event(NULL,NULL,NULL,NULL,'academic-year',pending.id,'ENDED',to_jsonb(pending),to_jsonb(changed),'Academic year ended','calendar');
 END LOOP;
 SELECT * INTO pending FROM academic_years WHERE status='PLANNED' AND activation_authorized_at IS NOT NULL
  AND today() BETWEEN start_date AND end_date FOR UPDATE;
 IF FOUND THEN
  UPDATE academic_years SET status='ACTIVE',version=version+1 WHERE id=pending.id RETURNING * INTO changed;
  PERFORM record_event(NULL,NULL,NULL,NULL,'academic-year',pending.id,'ACTIVATED',to_jsonb(pending),to_jsonb(changed),'Previously authorized activation took effect','calendar');
 END IF;
 IF NOT EXISTS(SELECT FROM academic_years WHERE status='ACTIVE' AND today() BETWEEN start_date AND end_date) THEN
  INSERT INTO notifications(staff_id,event_key,message,path)
  SELECT staff_id,'year-unavailable:'||extract(year FROM today()-interval '6 months'),
   'The current academic year needs configuration or activation before new applications can be submitted.','/admin/academic-years'
   FROM current_authority WHERE role='ADMIN' ON CONFLICT DO NOTHING;
 END IF;
END $$;

CREATE FUNCTION authorize_year_activation(p_actor uuid,p_year uuid,p_version integer,p_reason text,p_request text)
RETURNS academic_years LANGUAGE plpgsql AS $$
DECLARE appointment role_appointments; previous academic_years; revised academic_years;
BEGIN
 SELECT * INTO appointment FROM current_authority WHERE staff_id=p_actor AND role='ADMIN';
 IF NOT FOUND THEN PERFORM fail('Current Admin appointment required.','P0403'); END IF;
 SELECT * INTO previous FROM academic_years WHERE id=p_year AND status='PLANNED' AND version=p_version
 AND end_date>=today() AND activation_authorized_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('This year is ineligible or already authorized. Refresh the record.'); END IF;
 UPDATE academic_years SET activation_authorized_at=clock_timestamp(),version=version+1 WHERE id=p_year RETURNING * INTO revised;
 PERFORM record_event(p_actor,'ADMIN',appointment.id,NULL,'academic-year',p_year,'ACTIVATION_AUTHORIZED',to_jsonb(previous),to_jsonb(revised),p_reason,p_request);
 PERFORM reconcile_calendar();
 PERFORM reconcile_obligations();
 SELECT * INTO STRICT revised FROM academic_years WHERE id=p_year;
 RETURN revised;
END $$;

CREATE FUNCTION run_reconciliation() RETURNS text LANGUAGE plpgsql AS $$
DECLARE job work_items; outcome text;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended(current_schema()||'.reconcile',0)) THEN RETURN 'BUSY'; END IF;
 IF NOT EXISTS(SELECT FROM work_items WHERE status='PENDING' AND job_type='RECONCILE') THEN
  INSERT INTO work_items(job_type,idempotency_key) VALUES('RECONCILE','reconcile:'||floor(extract(epoch FROM now())/60))
   ON CONFLICT DO NOTHING;
 END IF;
 SELECT * INTO job FROM work_items WHERE status='PENDING' AND job_type='RECONCILE' AND available_at<=now()
 ORDER BY available_at,id LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RETURN 'IDLE'; END IF;
 BEGIN
  PERFORM reconcile_calendar();
  PERFORM reconcile_due_work();
  INSERT INTO notifications(staff_id,event_key,message,path)
  SELECT a.staff_id,a.id||':exam:'||o.scheduled_exam||':'||(o.scheduled_exam-today()),
    'Scheduled examination: '||o.scheduled_exam,'/app/nptel/active-courses/'||a.id||'/exam'
  FROM nptel_applications a JOIN course_offerings o ON o.id=a.offering_id
  JOIN current_employment e ON e.id=a.employment_id LEFT JOIN course_participations p ON p.application_id=a.id
  WHERE a.status='APPROVED' AND NOT a.attempt_closed AND p.actual_exam IS NULL AND o.scheduled_exam-today() IN (0,1,7,30)
  ON CONFLICT DO NOTHING;
  PERFORM capture_report_changes();
  UPDATE work_items SET status='COMPLETED',attempts=attempts+1,completed_at=clock_timestamp(),last_safe_error=NULL WHERE id=job.id;
  RETURN 'COMPLETED';
 EXCEPTION WHEN serialization_failure OR deadlock_detected THEN RAISE;
 WHEN OTHERS THEN
  outcome:=CASE WHEN job.attempts+1>=6 THEN 'FAILED' ELSE 'PENDING' END;
  UPDATE work_items SET status=outcome,attempts=attempts+1,
   available_at=now()+make_interval(mins=>1<<least(attempts,5)),
   last_safe_error='Reconciliation interrupted (SQLSTATE '||SQLSTATE||').' WHERE id=job.id;
  RETURN outcome;
 END;
END $$;

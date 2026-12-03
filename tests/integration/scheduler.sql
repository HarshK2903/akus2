-- Exercise recovery using a genuine PostgreSQL write error in this transaction.
DO $$
DECLARE admin_id uuid; employment uuid; first_day date; prior_year uuid; current_year academic_years; future_year academic_years; outsider uuid:=gen_random_uuid();
BEGIN
 first_day:=make_date(extract(year FROM today()-interval '6 months')::int,7,1);
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('OPS','Operations fixture','ops@cmrit.ac.in','Admin') RETURNING id INTO admin_id;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(admin_id,today(),'Isolated test') RETURNING id INTO employment;
 INSERT INTO role_appointments(staff_id,employment_id,role,start_date,source) VALUES(admin_id,employment,'ADMIN',today(),'Isolated test');
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES((first_day-interval '1 year')::date,2,'ACTIVE') RETURNING id INTO prior_year;
 INSERT INTO academic_years(start_date,buffer_months) VALUES(first_day,1) RETURNING * INTO current_year;
 INSERT INTO academic_years(start_date,buffer_months) VALUES((first_day+interval '1 year')::date,0) RETURNING * INTO future_year;
 ALTER TABLE notifications ADD CONSTRAINT reject_fixture_alert CHECK(event_key NOT LIKE 'year-unavailable:%');
 IF run_reconciliation()<>'PENDING' THEN RAISE EXCEPTION 'Write failure lost pending job'; END IF;
 IF NOT EXISTS(SELECT FROM work_items WHERE attempts=1 AND status='PENDING' AND available_at>now() AND last_safe_error LIKE '%23514%') THEN RAISE EXCEPTION 'Failure was not durably rescheduled'; END IF;
 IF (SELECT status FROM academic_years WHERE id=prior_year)<>'ACTIVE' THEN RAISE EXCEPTION 'Failed job left partial calendar writes'; END IF;
 IF run_reconciliation()<>'IDLE' OR (SELECT count(*) FROM work_items)<>1 THEN RAISE EXCEPTION 'Retry ignored backoff or accumulated jobs'; END IF;
 ALTER TABLE notifications DROP CONSTRAINT reject_fixture_alert;
 UPDATE work_items SET available_at=now();
 IF run_reconciliation()<>'COMPLETED' THEN RAISE EXCEPTION 'Retry failed'; END IF;
 IF NOT EXISTS(SELECT FROM work_items WHERE attempts=2 AND last_safe_error IS NULL AND completed_at IS NOT NULL)
  OR (SELECT status FROM academic_years WHERE id=prior_year)<>'ENDED' THEN RAISE EXCEPTION 'Retry missed year closure or retained error'; END IF;
 PERFORM reconcile_calendar();
 IF (SELECT count(*) FROM notifications WHERE staff_id=admin_id AND event_key LIKE 'year-unavailable:%')<>1
  OR (SELECT status FROM academic_years WHERE id=current_year.id)<>'PLANNED' THEN RAISE EXCEPTION 'Unapproved year started or duplicate warning'; END IF;
 BEGIN PERFORM authorize_year_activation(outsider,current_year.id,1,'No authority','test'); RAISE EXCEPTION 'Unauthorized year activation'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 SELECT * INTO current_year FROM authorize_year_activation(admin_id,current_year.id,1,'Authorized','test');
 SELECT * INTO future_year FROM authorize_year_activation(admin_id,future_year.id,1,'Next year approved','test');
 IF current_year.status<>'ACTIVE' OR future_year.status<>'PLANNED' OR future_year.activation_authorized_at IS NULL THEN RAISE EXCEPTION 'Effective-date activation failed'; END IF;
 IF NOT EXISTS(SELECT FROM audit_events WHERE resource_id=current_year.id AND actor_id=admin_id AND event='ACTIVATION_AUTHORIZED') THEN RAISE EXCEPTION 'Missing activation authority record'; END IF;
END $$;
